// ROLE: make a REDACTED COPY of an attached file - each sensitive value
// replaced by the same placeholder the prompt would use (<IBAN_1>, ...), so
// the Mappings panel and "Real values" work on the AI's reply too.
//
//   text / code / csv / json -> same file, values replaced
//   .pdf                     -> a text copy, "<name>.redacted.txt" (rewriting
//                               a PDF properly is out of reach; layout is lost)
//   .docx                    -> same file; per paragraph, the text of all its
//                               runs is joined, redacted, and put back into the
//                               first run (formatting inside a CHANGED
//                               paragraph is lost; others are untouched)
//   .xlsx                    -> same file; shared strings, inline strings and
//                               plain number cells
//
// The original file on disk is never touched. The caller re-scans the copy
// and warns if anything is still detected (files/interceptUploads.ts).

import { redactTextWithReport } from "../redaction/redactText"
import {
  decodeXml,
  extension,
  extractText,
  isPdf,
  isTextFile,
  OFFICE_PARTS
} from "./extractText"
import { readZip } from "./unzip"
import { writeZip } from "./zip"

const redact = (text: string) => redactTextWithReport(text).redacted

const encodeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

// Keeps leading/trailing spaces of the redacted text in Office XML.
const preserveSpace = (openTag: string) =>
  /xml:space=/.test(openTag) ? openTag : openTag.replace(/>$/, ' xml:space="preserve">')

// For each `block` (a Word paragraph, an Excel string), join the text of its
// `run`s, redact it, and if it changed put it all in the first run.
// Only text between tags changes, so the XML structure stays valid.
const redactBlocks = (xml: string, block: RegExp, run: RegExp) =>
  xml.replace(block, (part) => {
    const original = [...part.matchAll(run)].map((m) => decodeXml(m[2])).join("")
    const redacted = redact(original)
    if (redacted === original) return part
    let first = true
    return part.replace(run, (_m, open: string, _text: string, close: string) => {
      if (!first) return `${open}${close}`
      first = false
      return `${preserveSpace(open)}${encodeXml(redacted)}${close}`
    })
  })

const WORD_PARAGRAPH = /<w:p(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/w:p>/g
const WORD_RUN = /(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g
const EXCEL_STRING = /<(si|is)>[\s\S]*?<\/\1>/g // shared string / inline string
const EXCEL_RUN = /(<t(?:\s[^>]*)?>)([^<]*)(<\/t>)/g
// A plain number cell: no type (so not a shared string) and no formula.
const EXCEL_NUMBER_CELL = /<c\b((?:(?!\bt=)[^>])*)>\s*<v>([^<]*)<\/v>\s*<\/c>/g

const redactWordXml = (xml: string) => redactBlocks(xml, WORD_PARAGRAPH, WORD_RUN)

const redactExcelXml = (xml: string) =>
  redactBlocks(xml, EXCEL_STRING, EXCEL_RUN).replace(
    EXCEL_NUMBER_CELL,
    (cell, attrs: string, value: string) => {
      const redacted = redact(value)
      // A placeholder is text: the cell becomes an inline string.
      return redacted === value
        ? cell
        : `<c${attrs} t="inlineStr"><is><t>${encodeXml(redacted)}</t></is></c>`
    }
  )

const redactOffice = async (file: File, ext: "docx" | "xlsx") => {
  const parts = OFFICE_PARTS[ext]
  const redactXml = ext === "docx" ? redactWordXml : redactExcelXml
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const entries = (await readZip(await file.arrayBuffer())).map((entry) =>
    parts.test(entry.name)
      ? { name: entry.name, data: encoder.encode(redactXml(decoder.decode(entry.data))) }
      : entry
  )
  return new File([writeZip(entries)], file.name, { type: file.type })
}

export const canRedact = (file: File) =>
  isTextFile(file) || isPdf(file) || ["docx", "xlsx"].includes(extension(file.name))

// The redacted copy, or null if this file can't be redacted (unsupported
// type, unreadable PDF, damaged Office file).
export const redactFile = async (file: File): Promise<File | null> => {
  try {
    if (isTextFile(file)) {
      return new File([redact(await file.text())], file.name, { type: file.type })
    }
    if (isPdf(file)) {
      const extracted = await extractText(file)
      if (extracted.kind !== "text") return null
      const name = file.name.replace(/\.pdf$/i, "") + ".redacted.txt"
      return new File([redact(extracted.text)], name, { type: "text/plain" })
    }
    const ext = extension(file.name)
    if (ext === "docx" || ext === "xlsx") return await redactOffice(file, ext)
  } catch (error) {
    console.log("[VamiGuard] could not make a redacted copy:", error)
  }
  return null
}
