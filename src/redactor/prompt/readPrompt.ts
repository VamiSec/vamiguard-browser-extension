// ROLE: READ the text the user typed in the prompt box.
//
// Different editors store text differently (textarea value, <p> per line,
// <br> separators...). All paths return plain text with "\n" between lines.

export const getPromptText = (el: HTMLElement) => {
  // Lexical editor (Copilot): one <p> per line
  if (el.getAttribute("data-lexical-editor") === "true") {
    const paragraphs = el.querySelectorAll("p")
    if (paragraphs.length > 0) {
      const lines = Array.from(paragraphs).map((p) => p.textContent || "")
      while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop()
      const result = lines.join("\n")
      return result
    }
    return el.textContent || ""
  }

  // Plain <textarea>
  if (el instanceof HTMLTextAreaElement) {
    return el.value
  }

  // Gemini: text nodes and <br> directly inside the editor
  if (window.location.hostname === "gemini.google.com") {
    const lines: string[] = []
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const elem = node as Element
        if (elem.tagName === "BR") lines.push("")
        else lines.push(elem.textContent || "")
      } else if (node.nodeType === Node.TEXT_NODE) {
        lines.push(node.textContent || "")
      }
    })
    const result = lines.length > 0 ? lines.join("\n") : el.textContent || ""
    return result
  }

  // Properly extract text from contenteditable avoiding blank line artifacts
  const lines: string[] = []
  el.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || ""
      if (text.trim()) lines.push(text.trim())
    } else if (node instanceof Element) {
      const tag = node.tagName.toLowerCase()
      if (tag === "br") {
        lines.push("")
      } else if (["p", "div"].includes(tag)) {
        const text = (node.textContent || "").trim()
        if (text) lines.push(text)
        else lines.push("")
      } else {
        const text = (node.textContent || "").trim()
        if (text) lines.push(text)
      }
    }
  })
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop()
  const result = lines.join("\n")
  return result
}
