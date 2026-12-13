// PDF scanning: text extraction with pdf.js (its Node "legacy" build here;
// the extension loads Mozilla's ready-made pdf.min.mjs of the same version),
// the base64 transport, and the content-script side with
// the extension messaging stubbed. The real message path (content script ->
// background -> offscreen page) only runs in Chrome: test it by hand.

import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs"
import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { extractText } from "../src/redactor/files/extractText"
import { fromBase64, PDF_REQUEST, toBase64 } from "../src/redactor/files/pdfMessages"
import { pdfToText } from "../src/redactor/files/pdfText"
import { scanFile } from "../src/redactor/files/scanFile"
import { resetState } from "./helpers"

// Node has no extension worker file: let pdf.js parse in place.
;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker

// A one-page PDF with one line of Helvetica text per entry (none = no text,
// like a scanned page).
const makePdf = (lines: string[]): Uint8Array => {
  const stream = lines.length
    ? "BT /F1 12 Tf 14 TL 72 720 Td " + lines.map((l) => `(${l}) Tj T*`).join(" ") + " ET"
    : ""
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ]
  let pdf = "%PDF-1.4\n"
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(pdf)
}

const pdfFile = (bytes: Uint8Array, name = "facture.pdf") =>
  new File([bytes], name, { type: "application/pdf" })

// Stands in for background.ts + the offscreen page: decode, run pdf.js.
const relayToPdfJs = async (message: { type: string; data: string }) => {
  expect(message.type).toBe(PDF_REQUEST)
  try {
    return { text: await pdfToText(pdfjs, fromBase64(message.data)) }
  } catch {
    return { error: "unreadable" }
  }
}

const stubMessaging = (sendMessage: (message: any) => Promise<unknown>) =>
  vi.stubGlobal("chrome", { runtime: { sendMessage } })

beforeEach(() => resetState())
afterEach(() => vi.unstubAllGlobals())

describe("pdfToText", () => {
  it("reads every line of text", async () => {
    const text = await pdfToText(pdfjs, makePdf(["IBAN FR76 3000 6000 0112 3456 7890 189", "contact bob@example.com"]))
    expect(text).toBe("IBAN FR76 3000 6000 0112 3456 7890 189\ncontact bob@example.com")
  })

  it("returns no text for a page without any (scanned PDF)", async () => {
    expect((await pdfToText(pdfjs, makePdf([]))).trim()).toBe("")
  })

  it("throws on a damaged file", async () => {
    await expect(pdfToText(pdfjs, new TextEncoder().encode("%PDF-1.4 garbage"))).rejects.toThrow()
  })
})

describe("base64 transport", () => {
  it("round-trips bytes, including files bigger than one chunk", () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256)
    expect(fromBase64(toBase64(bytes))).toEqual(bytes)
  })
})

describe("extractText / scanFile on a PDF", () => {
  it("finds an IBAN and an email inside a PDF", async () => {
    stubMessaging(relayToPdfJs)
    const file = pdfFile(makePdf(["Virement IBAN FR76 3000 6000 0112 3456 7890 189", "bob@example.com"]))
    expect(await scanFile(file)).toEqual({
      kind: "found",
      findings: ["1 × email address", "1 × IBAN"]
    })
  })

  it("passes a clean PDF", async () => {
    stubMessaging(relayToPdfJs)
    expect(await scanFile(pdfFile(makePdf(["Meeting moved to Tuesday."])))).toEqual({ kind: "clean" })
  })

  it.each([
    ["a scanned PDF (no text)", async () => relayToPdfJs({ type: PDF_REQUEST, data: toBase64(makePdf([])) }), "no text found (scanned PDF?)"],
    ["a password-protected PDF", async () => ({ error: "password" }), "couldn't be read (password-protected)"],
    ["a damaged PDF", async () => ({ error: "unreadable" }), "couldn't be read (damaged)"],
    ["no answer from the extension", async () => undefined, "couldn't be read (damaged)"],
    ["a failed message", async () => Promise.reject(new Error("no receiver")), "couldn't be read (damaged)"]
  ])("explains %s", async (_, reply, reason) => {
    stubMessaging(reply)
    expect(await extractText(pdfFile(makePdf(["x"])))).toEqual({ kind: "unreadable", reason })
  })
})
