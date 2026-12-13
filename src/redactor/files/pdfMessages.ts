// ROLE: the messages that carry a PDF from the content script to the hidden
// offscreen page (relayed by background.ts) and its text back.
// The content script imports this file, so it must NOT import pdf.js.

export const PDF_REQUEST = "vamiguard:pdf-text" // content script -> background
export const PDF_OFFSCREEN = "vamiguard:offscreen-pdf" // background -> offscreen page
export const OFFSCREEN_URL = "tabs/offscreen.html"

// `detail` is the underlying error, logged in the page console by the content
// script, so a failure can be diagnosed without opening the extension consoles.
export type PdfReply = { text: string } | { error: "password" | "unreadable"; detail?: string }

// Extension messages are JSON, so the bytes travel as base64.
export const toBase64 = (bytes: Uint8Array) => {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export const fromBase64 = (base64: string) =>
  Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0))
