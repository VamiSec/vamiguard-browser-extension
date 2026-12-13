// ROLE: WRITE text back into the prompt box.
//
// Just setting `.value` or `.innerHTML` isn't enough: the site's framework
// (React, Lexical, ProseMirror) must notice the change, or it will ignore it
// when you press send. Each site therefore needs its own trick (see
// setPromptText below).

import { isCopilotHost } from "../config"
import { ui } from "../state"

// Copilot's Lexical editor ignores direct DOM edits. The page script can't be
// reached from here, so we fire an event and a listener does the typing.
// Call this once at startup.
export const attachLexicalBridge = () => {

  window.addEventListener("vamisec-set-lexical", (e: Event) => {
    const { text } = (e as CustomEvent).detail
    const el = document.querySelector(
      "#m365-chat-editor-target-element"
    ) as HTMLElement
    if (!el) return
    el.focus()
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(el)
    selection?.removeAllRanges()
    selection?.addRange(range)
    el.dispatchEvent(
      new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertReplacementText",
        data: text
      })
    )
  })
}

const setLexicalPrompt = (text: string) => {
  window.dispatchEvent(
    new CustomEvent("vamisec-set-lexical", { detail: { text } })
  )
}

const isLexicalEditor = (): boolean =>
  isCopilotHost() && !!document.querySelector('[data-lexical-editor="true"]')

// Replaces the whole prompt text with `nextValue`.
// Strategies, in order: Copilot (Lexical) -> <textarea> -> Gemini -> Claude ->
// everything else (ChatGPT, Grok...: rebuild one <p> per line).
export const setPromptText = (el: HTMLElement, nextValue: string) => {

  if (isLexicalEditor()) {
    setLexicalPrompt(nextValue)
    return
  }

  if (el instanceof HTMLTextAreaElement) {
    el.value = nextValue
    el.dispatchEvent(new Event("input", { bubbles: true }))
    return
  }

  el.focus()
  ui.lastPromptEl = el

  if (window.location.hostname === "gemini.google.com") {
    document.execCommand("selectAll", false)
    document.execCommand("insertText", false, nextValue)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    return
  }

  if (window.location.hostname === "claude.ai") {
    document.execCommand("selectAll", false)
    document.execCommand("insertText", false, nextValue)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    return
  }

  // ChatGPT, Grok, everything else
  const lines = nextValue.split("\n")
  const fragment = document.createDocumentFragment()
  lines.forEach((line, lineIdx) => {
    const p = document.createElement("p")
    if (line === "") {
      p.appendChild(document.createElement("br"))
    } else {
      p.textContent = line
    }
    fragment.appendChild(p)
  })

  el.innerHTML = ""
  el.appendChild(fragment)


  el.dispatchEvent(new Event("input", { bubbles: true }))
}
