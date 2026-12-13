// ROLE: what happens when the user clicks the footer's "Redact" or "Restore"
// button (the same two actions as before: "Redact All" / "Restore All").
//
// handleRedactClick:  read prompt -> layers 1 -> 2 -> 3 (layers/pipeline.ts) ->
//                     write it back -> save before/after -> refresh the mappings
//                     panel -> show a status.
// handleRestoreClick: turn every placeholder still in the prompt back into its
//                     value, using the mapping table. The text around them stays
//                     as the user edited it, so it works after any later edit.

import { EVENT_REPORT, eventsFromPlaceholders } from "../shared/events"
import { PLACEHOLDER_REGEX } from "./config"
import { getPromptElement } from "./prompt/findPrompt"
import { getPromptText } from "./prompt/readPrompt"
import {
  clearStoredState,
  getStoredOriginal,
  getStoredRedacted,
  getStoredState,
  setStoredState
} from "./prompt/storedState"
import { setPromptText } from "./prompt/writePrompt"
import { replaceFindings } from "./layers/decision/decide"
import { runPipeline } from "./layers/pipeline"
import { normalizeText, restoreText } from "./layers/decision/restore"
import { freedPlaceholders, prefs, reviewPlaceholders, ui } from "./state"
import { updateRedactionList } from "./ui/mappingsPanel"
import { updateStatus } from "./ui/status"

// "Redact All": replace sensitive values in the prompt with placeholders.
export const handleRedactClick = async (event: Event) => {
  event.preventDefault()
  if (!prefs.redactorEnabled) {
    updateStatus("Redactor disabled")
    return
  }
  const promptEl = getPromptElement()
  if (!promptEl) {
    updateStatus("No prompt box found")
    return
  }
  const originalRaw = getPromptText(promptEl)
  if (!originalRaw.trim()) {
    updateStatus("Prompt is empty")
    return
  }


  // Did we already redact this exact text? Decide whether to redact again.
  const storedState = getStoredState(promptEl)
  const storedRedacted = getStoredRedacted(promptEl)
  const storedOriginal = getStoredOriginal(promptEl)

  if (storedState === "redacted" && storedOriginal && storedRedacted) {
    const isFullyRedacted =
      normalizeText(originalRaw) === normalizeText(storedRedacted)
    const isFullyRestored =
      normalizeText(originalRaw) === normalizeText(storedOriginal)
    if (isFullyRedacted && !isFullyRestored) clearStoredState(promptEl)
    else if (isFullyRedacted && isFullyRestored) {
      /* proceed */
    } else if (isFullyRedacted) {
      updateStatus("Already redacted")
      return
    }
  }

  // The user edited the text since we last redacted: the saved copy is stale.
  if (
    storedState &&
    storedRedacted &&
    normalizeText(originalRaw) !== normalizeText(storedRedacted)
  ) {
    clearStoredState(promptEl)
  }

  // Put back any placeholders already in the text so we redact from clean text.
  const original = restoreText(originalRaw, true)

  // Layer 1, Layer 2 (Enhanced mode), then Layer 3 decides and hides. Values
  // it is not sure about are hidden too, and listed for the user to check.
  const created: string[] = []
  const { redacted, review } = replaceFindings(
    original,
    await runPipeline(original),
    created
  )
  reviewPlaceholders.clear()
  review.forEach((ph) => reviewPlaceholders.add(ph))
  // Human in the loop: the "Is this sensitive?" card opens on the next scan.
  ui.reviewCardOpen = review.length > 0

  // Replace the text in the box, and remember both versions for "Restore All".
  setPromptText(promptEl, redacted)

  setStoredState(promptEl, { original, redacted, state: "redacted" })
  ui.lastRedaction = { original, redacted, promptEl }
  const placeholdersForList = redacted.match(PLACEHOLDER_REGEX) || []
  updateRedactionList(placeholdersForList)

  // Managed mode: tell the company what was hidden (types and counts, never the text).
  if (created.length) {
    const events = eventsFromPlaceholders(created, window.location.hostname)
    chrome.runtime.sendMessage({ type: EVENT_REPORT, events }).catch(() => {})
  }

  const total = created.length
  const toCheck = review.length ? ` · ${review.length} to check` : ""
  updateStatus(
    total
      ? `Redacted ${total} item${total === 1 ? "" : "s"}${toCheck}`
      : "No Sensitive data found"
  )
  ui.reviewChanged() // re-scan now: footer, orange badges, and the card
}

// "Restore All": turn every placeholder still in the prompt back into its value.
export const handleRestoreClick = (event: Event) => {
  event.preventDefault()
  if (!prefs.redactorEnabled) {
    updateStatus("Redactor disabled")
    return
  }
  // Prefer the current prompt box; fall back to the last one we redacted.
  const promptEl = getPromptElement()
  const sourceEl =
    (promptEl && document.contains(promptEl) ? promptEl : null) ||
    (ui.lastRedaction && document.contains(ui.lastRedaction.promptEl)
      ? ui.lastRedaction.promptEl
      : null)
  if (!sourceEl) {
    updateStatus("Nothing to restore")
    return
  }

  // Put back EVERY placeholder still in the box, using the mapping table, and
  // leave the rest of the text exactly as the user edited it. We deliberately do
  // not compare with the saved before/after copy: deleting or adding something
  // after redacting must not stop the remaining placeholders from being restored.
  const currentText = getPromptText(sourceEl)
  const restored = restoreText(currentText)
  if (restored === currentText) {
    updateStatus("Nothing to restore")
    return
  }

  setPromptText(sourceEl, restored)
  clearStoredState(sourceEl) // the saved copies no longer describe this text
  freedPlaceholders.clear()
  reviewPlaceholders.clear()
  // The panel lists what is still a placeholder in the text (normally nothing now),
  // so a placeholder the user deleted by hand disappears from it too.
  updateRedactionList(restored.match(PLACEHOLDER_REGEX) || [])
  updateStatus("Restored original")
}
