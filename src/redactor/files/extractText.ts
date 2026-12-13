// ROLE: turn an attached file into plain text the detectors can scan.
//
//   text / code / csv / json  -> read directly
//   .docx / .xlsx             -> unzip, keep the text of the Office XML parts
//   .pdf                      -> read by pdf.js in the hidden offscreen page
//   images, audio, video      -> not scanned at all (no text without OCR)
//   anything else             -> "unreadable": the user decides

import { PDF_REQUEST, toBase64, type PdfReply } from "./pdfMessages"
import { readZipEntries } from "./unzip"

export const MAX_FILE_BYTES = 10 * 1024 * 1024

export type Extraction =
  | { kind: "text"; text: string }
  | { kind: "unreadable"; reason: string }

const TEXT_EXTENSIONS = new Set(
  ("txt csv tsv json md xml html htm log yaml yml ini env conf cfg toml properties sql " +
    "js ts jsx tsx py java c cpp h cs go rb php sh ps1 rs kt swift").split(" ")
)

export const extension = (name: string) => name.toLowerCase().split(".").pop() ?? ""

export const isTextFile = (file: File) =>
  TEXT_EXTENSIONS.has(extension(file.name)) ||
  file.type.startsWith("text/") ||
  file.type === "application/json"

export const isPdf = (file: File) =>
  extension(file.name) === "pdf" || file.type === "application/pdf"

// Images, audio and video carry no text we can read: let them through
// without stopping the upload.
export const isScannable = (file: File) => !/^(image|audio|video)\//.test(file.type)

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }

// "A &amp; B &#233;" -> "A & B é"
export const decodeXml = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#"
      ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : ENTITIES[e] ?? m
  )

// Office XML -> text. Paragraphs, rows and shared strings become new lines,
// cells and tabs become spaces, every other tag disappears so that text split
// across runs ("FR76 30" + "00 ...") is joined back together.
export const officeXmlToText = (xml: string) =>
  decodeXml(
    xml
      .replace(/<c\b[^>]*\bt="s"[^>]*>[\s\S]*?<\/c>/g, " ") // xlsx: index into sharedStrings, not text
      .replace(/<\/(w:p|si|row)>/g, "\n")
      .replace(/<\/c>|<\/f>|<w:tab\/>|<w:br\/>/g, " ") // </f>: keep a formula apart from its value
      .replace(/<[^>]+>/g, "")
  )

// The parts of a Word / Excel file that hold the text people typed.
export const OFFICE_PARTS: Record<string, RegExp> = {
  docx: /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/,
  xlsx: /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/
}

// pdf.js is too big for the content script (it runs on every page), so the
// background passes the file to the hidden offscreen page (src/tabs/).
const readPdf = async (file: File): Promise<Extraction> => {
  const data = toBase64(new Uint8Array(await file.arrayBuffer()))
  const reply: PdfReply | undefined = await chrome.runtime
    .sendMessage({ type: PDF_REQUEST, data })
    .catch((error) => ({ error: "unreadable", detail: `content script: ${error?.message ?? error}` }))
  if (!reply || "error" in reply) {
    console.log("[VamiGuard] PDF not read:", (reply && "error" in reply && reply.detail) || "no reply from the background")
    const password = reply && "error" in reply && reply.error === "password"
    return { kind: "unreadable", reason: `couldn't be read (${password ? "password-protected" : "damaged"})` }
  }
  if (!reply.text.trim()) {
    return { kind: "unreadable", reason: "no text found (scanned PDF?)" }
  }
  return { kind: "text", text: reply.text }
}

export const extractText = async (file: File): Promise<Extraction> => {
  if (file.size > MAX_FILE_BYTES) return { kind: "unreadable", reason: "too large to check" }

  if (isTextFile(file)) return { kind: "text", text: await file.text() }
  if (isPdf(file)) return readPdf(file)

  const parts = OFFICE_PARTS[extension(file.name)]
  if (!parts) return { kind: "unreadable", reason: "this file type can't be checked" }
  try {
    const entries = await readZipEntries(await file.arrayBuffer(), (name) => parts.test(name))
    return { kind: "text", text: [...entries.values()].map(officeXmlToText).join("\n") }
  } catch {
    return { kind: "unreadable", reason: "couldn't be read (password-protected or damaged)" }
  }
}
