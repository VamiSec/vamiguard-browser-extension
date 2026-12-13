// ROLE: remember what the prompt looked like BEFORE and AFTER redaction.
//
// The two versions are saved on the prompt element itself as data-* attributes.
// This is what lets "Restore All" put the original text back, and lets us
// notice if the user edited the text in between.

// "redacted" = box currently holds the redacted text; "original" = restored.
export type StoredState = "redacted" | "original"

export const getStoredOriginal = (el: HTMLElement) =>
  el.getAttribute("data-vamisec-original")
export const getStoredRedacted = (el: HTMLElement) =>
  el.getAttribute("data-vamisec-redacted")
export const getStoredState = (el: HTMLElement) =>
  el.getAttribute("data-vamisec-state")

export const setStoredState = (
  el: HTMLElement,
  data: { original: string; redacted: string; state: StoredState }
) => {
  el.setAttribute("data-vamisec-original", data.original)
  el.setAttribute("data-vamisec-redacted", data.redacted)
  el.setAttribute("data-vamisec-state", data.state)
}

export const clearStoredState = (el: HTMLElement) => {
  el.removeAttribute("data-vamisec-original")
  el.removeAttribute("data-vamisec-redacted")
  el.removeAttribute("data-vamisec-state")
}
