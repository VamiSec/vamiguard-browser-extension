// ROLE: FIND the chat input box on the page.
//
// Every AI site builds it differently (textarea, ProseMirror, Lexical, ...),
// so getPromptElement() tries a list of known shapes, most specific first.

import { AI_REPLY_ROOT_SELECTORS } from "../assistant/selectors"
import { isCopilotHost } from "../config"
import { ui } from "../state"

// Does this element look like somewhere the user types?
export const isPromptCandidate = (el: Element | null) => {
  if (!el || !(el instanceof HTMLElement)) return false
  // An editable block inside an AI reply is not where the user types a prompt.
  if (el.closest(AI_REPLY_ROOT_SELECTORS.join(","))) return false
  if (el instanceof HTMLTextAreaElement) return true
  if (el.getAttribute("contenteditable") === "true") return true
  if (el.getAttribute("role") === "textbox") return true
  if (el.id === "prompt-textarea") return true
  if (el.id === "userInput") return true
  if (el.getAttribute("data-lexical-editor") === "true") return true
  return false
}

// Returns the prompt box, or null if there is none yet.
// Order: 1) the one the user last focused  2) the focused element
//        3) site-specific selectors       4) generic textarea/contenteditable
export const getPromptElement = (): HTMLElement | null => {
  // 1) The box the user last clicked into, if it is still on the page.
  if (ui.lastPromptEl && document.contains(ui.lastPromptEl))
    return ui.lastPromptEl

  // 2) Whatever is focused right now.
  const active = document.activeElement
  if (isPromptCandidate(active)) return active as HTMLElement

  // 3) Search inside <main> so we don't pick up unrelated inputs (search bars...).
  const root = document.querySelector("main") ?? document

  // Hardcoded for Copilot
  if (isCopilotHost()) {
    const copilotEditor = document.querySelector(
      "#m365-chat-editor-target-element"
    ) as HTMLElement
    if (copilotEditor) return copilotEditor
  }

  // Lexical editor (used by Copilot)
  const lexical = document.querySelector('[data-lexical-editor="true"]')
  if (lexical) return lexical as HTMLElement

  // Copilot / generic composer inputs
  const copilotInput =
    root.querySelector("#userInput") ||
    root.querySelector("textarea[data-testid='composer-input']")
  if (copilotInput) return copilotInput as HTMLElement

  // Grok
  const grokInput =
    root.querySelector("textarea[placeholder*=\"What's on your mind\"]") ||
    root.querySelector("textarea[placeholder*='Ask']")
  if (grokInput) return grokInput as HTMLElement

  // DeepSeek / Quill-based editors
  const known =
    root.querySelector("[data-testid='chat-input']") ||
    root.querySelector(".ql-editor[contenteditable='true']")
  if (known) return known as HTMLElement

  // 4) Any plain textarea that is really on screen (some sites keep a hidden
  //    helper textarea to measure text height: never pick that one).
  const visibleTextarea = Array.from(root.querySelectorAll("textarea")).find(
    (t) => t.getAttribute("aria-hidden") !== "true" && t.offsetHeight > 0
  )
  const textarea =
    root.querySelector("textarea[data-testid='prompt-textarea']") || visibleTextarea
  if (textarea) return textarea as HTMLElement

  // ...or any rich-text editor (ChatGPT / Claude / Gemini use contenteditable).
  const editable =
    root.querySelector("#prompt-textarea.ProseMirror") ||
    root.querySelector("#prompt-textarea") ||
    root.querySelector(".ProseMirror[contenteditable='true']") ||
    root.querySelector(
      "[contenteditable='true'][data-testid='prompt-textarea']"
    ) ||
    root.querySelector("[role='textbox'][contenteditable='true']") ||
    root.querySelector("[contenteditable='true']") ||
    root.querySelector("[role='textbox']")
  if (editable) return editable as HTMLElement

  return null
}
