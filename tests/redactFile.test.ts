// Redacted copies of attached files: the ZIP writer, each file type, and the
// upload decision (chooseUploads) with the dialog stubbed. Replaying the
// upload with the copy must still be checked by hand on each site.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { extractText } from "../src/redactor/files/extractText"
import { chooseUploads } from "../src/redactor/files/interceptUploads"
import { canRedact, redactFile } from "../src/redactor/files/redactFile"
import { scanFile } from "../src/redactor/files/scanFile"
import { readZip } from "../src/redactor/files/unzip"
import { crc32, writeZip } from "../src/redactor/files/zip"
import { restoreText } from "../src/redactor/layers/decision/restore"
import type { FileReport, UploadChoice } from "../src/redactor/ui/fileWarning"
import { resetState } from "./helpers"

const IBAN = "FR76 3000 6000 0112 3456 7890 189"
const encode = (s: string) => new TextEncoder().encode(s)
const decode = (b: Uint8Array) => new TextDecoder().decode(b)
const zipFile = (name: string, entries: Record<string, string | Uint8Array>) =>
  new File(
    [writeZip(Object.entries(entries).map(([n, d]) => ({ name: n, data: typeof d === "string" ? encode(d) : d })))],
    name
  )
const entryText = async (file: File, name: string) =>
  decode((await readZip(await file.arrayBuffer())).find((e) => e.name === name)!.data)

const IMAGE = Uint8Array.from({ length: 256 }, (_, i) => i) // binary part, must survive untouched
const BOLD_PARAGRAPH = "<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold title</w:t></w:r></w:p>"
const docx = () =>
  zipFile("contrat.docx", {
    "word/document.xml":
      "<w:document><w:body>" +
      BOLD_PARAGRAPH +
      `<w:p><w:r><w:t>Virement sur ${IBAN.slice(0, 10)}</w:t></w:r><w:r><w:t>${IBAN.slice(10)}</w:t></w:r></w:p>` +
      "</w:body></w:document>",
    "word/media/image1.png": IMAGE
  })

const xlsx = (extraCells = "") =>
  zipFile("export.xlsx", {
    "xl/sharedStrings.xml": "<sst><si><t>bob@example.com</t></si><si><t>Name</t></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" s="2"><v>4111111111111111</v></c>' +
      `<c r="C1"><v>42</v></c>${extraCells}</row></sheetData></worksheet>`
  })

beforeEach(() => {
  resetState()
  vi.spyOn(console, "log").mockImplementation(() => {})
})
afterEach(() => vi.unstubAllGlobals())

describe("zip writer", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(encode("123456789")).toString(16)).toBe("cbf43926")
  })

  it("round-trips text and binary entries", async () => {
    const zip = writeZip([
      { name: "a.xml", data: encode("<a>é</a>") },
      { name: "media/x.png", data: IMAGE }
    ])
    const entries = await readZip(zip.buffer as ArrayBuffer)
    expect(entries.map((e) => e.name)).toEqual(["a.xml", "media/x.png"])
    expect(decode(entries[0].data)).toBe("<a>é</a>")
    expect(entries[1].data).toEqual(IMAGE)
  })
})

describe("canRedact", () => {
  it.each([
    ["notes.txt", "text/plain", true],
    ["data.csv", "", true],
    ["facture.pdf", "application/pdf", true],
    ["contrat.docx", "", true],
    ["export.xlsx", "", true],
    ["photo.png", "image/png", false],
    ["archive.zip", "", false]
  ])("%s -> %s", (name, type, expected) => {
    expect(canRedact(new File(["x"], name, { type }))).toBe(expected)
  })
})

describe("redactFile", () => {
  it("text file: same name, values replaced, restorable", async () => {
    const copy = (await redactFile(new File([`IBAN ${IBAN}, mail bob@example.com`], "notes.txt", { type: "text/plain" })))!
    expect(copy.name).toBe("notes.txt")
    expect(await copy.text()).toBe("IBAN <IBAN_1>, mail <EMAIL_1>")
    expect(restoreText(await copy.text())).toBe(`IBAN ${IBAN}, mail bob@example.com`)
  })

  it("docx: redacts a value split across runs, leaves the rest untouched", async () => {
    const copy = (await redactFile(docx()))!
    expect(copy.name).toBe("contrat.docx")
    const xml = await entryText(copy, "word/document.xml")
    expect(xml).toContain(BOLD_PARAGRAPH) // unchanged paragraph keeps its formatting
    expect(xml).toContain('<w:t xml:space="preserve">Virement sur &lt;IBAN_1&gt;</w:t></w:r><w:r><w:t></w:t>')
    const media = (await readZip(await copy.arrayBuffer())).find((e) => e.name === "word/media/image1.png")!
    expect(media.data).toEqual(IMAGE)
    expect(await scanFile(copy)).toEqual({ kind: "clean" })
  })

  it("xlsx: redacts shared strings and number cells, keeps other cells", async () => {
    const copy = (await redactFile(xlsx()))!
    expect(await entryText(copy, "xl/sharedStrings.xml")).toContain(
      '<t xml:space="preserve">&lt;EMAIL_1&gt;</t>'
    )
    const sheet = await entryText(copy, "xl/worksheets/sheet1.xml")
    expect(sheet).toContain('<c r="B1" s="2" t="inlineStr"><is><t>&lt;CC_1&gt;</t></is></c>')
    expect(sheet).toContain('<c r="A1" t="s"><v>0</v></c>') // index into sharedStrings: untouched
    expect(sheet).toContain('<c r="C1"><v>42</v></c>')
    expect(await scanFile(copy)).toEqual({ kind: "clean" })
  })

  it("pdf: a text copy named <name>.redacted.txt", async () => {
    vi.stubGlobal("chrome", { runtime: { sendMessage: async () => ({ text: "contact bob@example.com" }) } })
    const copy = (await redactFile(new File(["%PDF"], "facture.pdf", { type: "application/pdf" })))!
    expect(copy.name).toBe("facture.redacted.txt")
    expect(copy.type).toBe("text/plain")
    expect(await copy.text()).toBe("contact <EMAIL_1>")
  })

  it("returns null when no copy can be made", async () => {
    expect(await redactFile(new File(["not a zip".repeat(5)], "locked.docx"))).toBeNull()
    expect(await redactFile(new File(["x"], "photo.png", { type: "image/png" }))).toBeNull()
  })

  it("the redacted docx is still a readable Word file", async () => {
    const text = await extractText((await redactFile(docx()))!)
    expect(text).toEqual({ kind: "text", text: "Bold title\nVirement sur <IBAN_1>\n" })
  })
})

describe("chooseUploads (dialog stubbed)", () => {
  const secret = () => new File([`IBAN ${IBAN}`], "secret.txt", { type: "text/plain" })
  const clean = () => new File(["Meeting on Tuesday"], "clean.txt", { type: "text/plain" })
  const onRedacted = () => {}
  // The dialog, stubbed: always answers `choice` (and records its arguments).
  const fakeConfirm = (choice: UploadChoice) =>
    vi.fn<(reports: FileReport[], options?: object) => Promise<UploadChoice>>(async () => choice)

  it("uploads clean files without asking", async () => {
    const confirm = fakeConfirm("cancel")
    expect(await chooseUploads([clean()], { confirm, onRedacted })).toEqual(new Map())
    expect(confirm).not.toHaveBeenCalled()
  })

  it("offers the redacted copy when one can be made", async () => {
    const confirm = fakeConfirm("cancel")
    expect(await chooseUploads([secret()], { confirm, onRedacted })).toBeNull()
    expect(confirm).toHaveBeenCalledWith([{ name: "secret.txt", lines: ["1 × IBAN"] }], { canRedact: true })
  })

  it("does not offer it for a file that couldn't be checked", async () => {
    const confirm = fakeConfirm("original")
    await chooseUploads([new File(["PK"], "archive.zip")], { confirm, onRedacted })
    expect(confirm.mock.calls[0][1]).toEqual({ canRedact: false })
  })

  it("'Upload anyway' keeps the originals", async () => {
    const confirm = fakeConfirm("original")
    expect(await chooseUploads([secret()], { confirm, onRedacted })).toEqual(new Map())
  })

  it("'Upload redacted copy' swaps in the copy", async () => {
    const file = secret()
    const redacted = vi.fn()
    const copies = (await chooseUploads([file], { confirm: async () => "redact", onRedacted: redacted }))!
    expect(await copies.get(file)!.text()).toBe("IBAN <IBAN_1>")
    expect(redacted).toHaveBeenCalled()
  })

  it("asks again if the copy still contains something", async () => {
    // A formula cell is left untouched on purpose, so its card number remains.
    const file = xlsx('<c r="D1"><f>A1</f><v>5555555555554444</v></c>')
    const confirm = fakeConfirm("redact")
    confirm.mockResolvedValueOnce("redact").mockResolvedValueOnce("cancel")
    expect(await chooseUploads([file], { confirm, onRedacted })).toBeNull()
    expect(confirm).toHaveBeenLastCalledWith(
      [{ name: "export.xlsx", lines: ["Still found: 1 × card number"] }],
      { title: "The redacted copy may not be clean" }
    )
  })
})
