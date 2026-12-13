// Attached-file scanning: text extraction (txt, docx, xlsx), the ZIP reader,
// and the summary shown in the warning dialog. The DOM side (catching the
// upload and replaying it) can only be tested by hand on each site.

import { deflateRawSync } from "node:zlib"

import { beforeEach, describe, expect, it } from "vitest"

import {
  extractText,
  isScannable,
  MAX_FILE_BYTES,
  officeXmlToText
} from "../src/redactor/files/extractText"
import { scanFile } from "../src/redactor/files/scanFile"
import { readZipEntries } from "../src/redactor/files/unzip"
import { resetState } from "./helpers"

beforeEach(() => resetState())

// Builds a ZIP in memory: each entry deflated, or stored when `stored` is set.
const makeZip = (entries: Record<string, string>, stored = false): Uint8Array => {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name)
    const raw = Buffer.from(text)
    const data = stored ? raw : deflateRawSync(raw)
    const method = stored ? 0 : 8
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBuf, data)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const dir = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(entries).length, 8)
  end.writeUInt16LE(Object.keys(entries).length, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, dir, end]))
}

const file = (name: string, content: string | Uint8Array, type = "") =>
  new File([content], name, { type })

// A Word paragraph whose IBAN is split across two runs, as Word often does.
const DOCX_XML =
  '<w:document><w:body><w:p><w:r><w:t>Virement sur FR76 3000 60</w:t></w:r>' +
  "<w:r><w:t>00 0112 3456 7890 189</w:t></w:r></w:p></w:body></w:document>"

const docx = (stored = false) =>
  file("contrat.docx", makeZip({ "word/document.xml": DOCX_XML, "docProps/app.xml": "<x>ignored</x>" }, stored))

// sharedStrings holds the text cells; a sheet cell of type "s" is only an
// index into it, while a plain cell holds its value (here a card number).
const xlsx = () =>
  file(
    "export.xlsx",
    makeZip({
      "xl/sharedStrings.xml": "<sst><si><t>bob@example.com</t></si></sst>",
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c>' +
        '<c r="B1"><v>4111111111111111</v></c></row></sheetData></worksheet>'
    })
  )

describe("readZipEntries", () => {
  it.each([false, true])("reads wanted entries (stored = %s)", async (stored) => {
    const zip = makeZip({ "a.xml": "<a>1</a>", "b.xml": "<b>2</b>" }, stored)
    const entries = await readZipEntries(zip.buffer as ArrayBuffer, (n) => n === "b.xml")
    expect([...entries]).toEqual([["b.xml", "<b>2</b>"]])
  })

  it("throws on something that is not a ZIP file", async () => {
    const notZip = new TextEncoder().encode("encrypted Office file".repeat(5))
    await expect(readZipEntries(notZip.buffer as ArrayBuffer, () => true)).rejects.toThrow("not a ZIP")
  })
})

describe("officeXmlToText", () => {
  it("joins text split across runs, one line per paragraph", () => {
    expect(officeXmlToText(DOCX_XML)).toBe(
      "Virement sur FR76 3000 6000 0112 3456 7890 189\n"
    )
  })

  it("decodes XML entities", () => {
    expect(officeXmlToText("<w:t>A &amp; B &lt;x&gt; &#233;&#xE9;</w:t>")).toBe("A & B <x> éé")
  })

  it("separates cells and skips shared-string indexes", () => {
    expect(officeXmlToText('<row><c t="s"><v>0</v></c><c><v>12</v></c><c><v>34</v></c></row>')).toBe(
      " 12 34 \n"
    )
  })
})

describe("isScannable", () => {
  it.each([
    ["image/png", false],
    ["video/mp4", false],
    ["audio/mpeg", false],
    ["text/plain", true],
    ["application/pdf", true],
    ["", true]
  ])("%s -> %s", (type, expected) => {
    expect(isScannable(file("x", "", type))).toBe(expected)
  })
})

describe("extractText", () => {
  it("reads text and code files directly", async () => {
    expect(await extractText(file("notes.md", "hello"))).toEqual({ kind: "text", text: "hello" })
    expect(await extractText(file("x.bin", "hi", "text/plain"))).toEqual({ kind: "text", text: "hi" })
  })

  it.each([false, true])("reads a .docx, compressed or not (stored = %s)", async (stored) => {
    const result = await extractText(docx(stored))
    expect(result).toEqual({
      kind: "text",
      text: "Virement sur FR76 3000 6000 0112 3456 7890 189\n"
    })
  })

  it("reads an .xlsx: shared strings and cell values", async () => {
    const result = await extractText(xlsx())
    expect(result.kind).toBe("text")
    if (result.kind === "text") {
      expect(result.text).toContain("bob@example.com")
      expect(result.text).toContain("4111111111111111")
    }
  })

  it.each([
    [file("archive.zip", "PK"), "this file type can't be checked"],
    [file("locked.docx", "not a zip at all".repeat(5)), "couldn't be read (password-protected or damaged)"],
    [file("big.txt", new Uint8Array(MAX_FILE_BYTES + 1)), "too large to check"]
  ])("%#: unreadable -> %s", async (f, reason) => {
    expect(await extractText(f)).toEqual({ kind: "unreadable", reason })
  })
})

describe("scanFile", () => {
  it("finds an IBAN split across Word runs", async () => {
    expect(await scanFile(docx())).toEqual({ kind: "found", findings: ["1 × IBAN"] })
  })

  it("finds an email and a card number in a spreadsheet", async () => {
    const result = await scanFile(xlsx())
    expect(result).toEqual({
      kind: "found",
      findings: ["1 × email address", "1 × card number"]
    })
  })

  it("counts a national number once, not also as a phone", async () => {
    const text = "NIR 1 51 02 46 102 043 25, IBAN DE89370400440532013000, tel 06 12 34 56 78"
    expect(await scanFile(file("rh.txt", text))).toEqual({
      kind: "found",
      findings: ["1 × phone number", "1 × FR_NIR", "1 × IBAN"]
    })
  })

  it("passes a clean file", async () => {
    expect(await scanFile(file("notes.txt", "Meeting moved to Tuesday."))).toEqual({ kind: "clean" })
  })

  it("respects the user's switches", async () => {
    resetState({ redactEmailsEnabled: false })
    expect(await scanFile(file("a.txt", "mail bob@example.com"))).toEqual({ kind: "clean" })
  })

  it("passes on why a file couldn't be checked", async () => {
    expect(await scanFile(file("archive.zip", "PK"))).toEqual({
      kind: "unreadable",
      reason: "this file type can't be checked"
    })
  })
})
