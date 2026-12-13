// ROLE: PDF bytes -> plain text, with pdf.js.
//
// pdf.js is passed in rather than imported: the bundler (Parcel) breaks pdf.js
// when it bundles it (it moves a dynamic import out of a class, leaving a
// private #field outside its class -> SyntaxError). So the extension loads
// Mozilla's ready-made pdf.min.mjs as a plain file (src/tabs/offscreen.tsx),
// and the tests pass in the Node build.

import type * as PdfJs from "pdfjs-dist"

export type PdfLib = Pick<typeof PdfJs, "getDocument">

// One line per text line, pages separated by a blank line. Throws on an
// encrypted or damaged file (error.name "PasswordException" for a password).
export const pdfToText = async (pdfjs: PdfLib, data: Uint8Array): Promise<string> => {
  // No font loading: only the text is needed. (pdf.js 6 never uses eval, so
  // it fits the extension's security policy.)
  const task = pdfjs.getDocument({ data, disableFontFace: true })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const { items } = await (await pdf.getPage(n)).getTextContent()
      pages.push(items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""))
    }
    return pages.join("\n\n")
  } finally {
    await task.destroy()
  }
}
