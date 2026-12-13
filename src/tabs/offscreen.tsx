// ROLE: the hidden "offscreen" page that reads PDFs and runs GLiNER (Layer 2).
// background.ts opens it the first time either is needed; it is never shown. Keeping pdf.js here
// means websites never load it - only this page does, and only when needed.
//
// pdf.js is NOT bundled: the bundler breaks it (see files/pdfText.ts). The
// package.json manifest lists Mozilla's ready-made pdf.min.mjs and
// pdf.worker.min.mjs under web_accessible_resources, which makes Plasmo copy
// them unchanged into the extension; this page loads them as plain files.
// Their `matches` is https://vamiguard.invalid/* on purpose: a domain that
// can't exist, so no website can reach (or fingerprint) them. Don't add
// use_dynamic_url: getURL() would then return a random origin that this
// page's CSP ('self') blocks - which made every PDF fail.

import { fromBase64, PDF_OFFSCREEN, type PdfReply } from "../redactor/files/pdfMessages"
import { pdfToText, type PdfLib } from "../redactor/files/pdfText"
import { NER_OFFSCREEN, NER_PREPARE, type NerReply } from "../redactor/layers/ner/messages"
import { askModel, prepareModel } from "../redactor/layers/ner/offscreen"

type PdfJsGlobal = PdfLib & { GlobalWorkerOptions: { workerSrc: string } }

let pdfjs: Promise<PdfJsGlobal> | null = null

// Loads pdf.min.mjs once; it puts itself on globalThis.pdfjsLib.
const loadPdfJs = () =>
  (pdfjs ??= new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.type = "module"
    script.src = chrome.runtime.getURL("pdf.min.mjs")
    script.onload = () => {
      const lib = (globalThis as { pdfjsLib?: PdfJsGlobal }).pdfjsLib
      if (!lib) return reject(new Error("pdf.js did not load"))
      lib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("pdf.worker.min.mjs")
      resolve(lib)
    }
    script.onerror = () => reject(new Error("pdf.js could not be loaded"))
    document.head.appendChild(script)
  }))

chrome.runtime.onMessage.addListener((message, _sender, sendResponse: (reply: PdfReply) => void) => {
  if (message?.type !== PDF_OFFSCREEN) return
  loadPdfJs()
    .then((lib) => pdfToText(lib, fromBase64(message.data)))
    .then(
      (text) => sendResponse({ text }),
      (error) => {
        // Visible in chrome://extensions > VamiGuard > "offscreen.html" (inspect).
        console.log("[VamiGuard] PDF could not be read:", error)
        sendResponse({
          error: error?.name === "PasswordException" ? "password" : "unreadable",
          detail: `offscreen: ${error?.name ?? "Error"}: ${error?.message ?? error}`
        })
      }
    )
  return true // the reply comes later
})

// Layer 2: GLiNER lives here too (layers/ner/offscreen.ts), loaded once and
// shared by every tab.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse: (reply: NerReply) => void) => {
  if (message?.type === NER_PREPARE) void prepareModel()
  if (message?.type !== NER_OFFSCREEN) return
  askModel(message.text, sendResponse)
  return true // the reply may come later
})

// Plasmo renders a component for every page in tabs/; nothing to show here.
const Offscreen = () => null
export default Offscreen
