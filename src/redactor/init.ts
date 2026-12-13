// ROLE: the START-UP SEQUENCE. Called once when the content script loads.
//
// Read this file first - it is the table of contents of the whole redactor.
// It builds the UI, finds the prompt box, loads settings, and wires up the
// listeners; everything else happens in response to those.

import { startAssistantObserver } from "./assistant/observer"
import { SUPPORTED_HOSTS } from "./config"
import { interceptUploads } from "./files/interceptUploads"
import { getPromptElement, isPromptCandidate } from "./prompt/findPrompt"
import { attachLexicalBridge } from "./prompt/writePrompt"
import { loadSettings, watchSettingsChanges } from "./settings"
import { prefs, ui } from "./state"
import { ensureControls, setUiVisible } from "./ui/mappingsPanel"
import { startMonitoring, stopMonitoring } from "./ui/monitor"
import { startSelectionHide } from "./ui/selectionHide"
import { applySiteRule } from "./ui/siteRule"
import { ensureStyles } from "./ui/styles"

export const init = async () => {
  attachLexicalBridge()

  // Only run on the AI sites we support (the script is injected everywhere).
  const host = window.location.hostname
  const supported = SUPPORTED_HOSTS.some(
    (h) => host === h || host.endsWith("." + h)
  )
  if (!supported) return

  // Managed mode: the company may warn about or block this AI site.
  ensureStyles()
  if (await applySiteRule(host)) return

  // 1. Build the UI, start watching AI replies, and catch file uploads.
  interceptUploads()
  startAssistantObserver()
  ensureStyles()
  ensureControls()
  startSelectionHide() // select text in the prompt -> Hide, select a placeholder -> Restore

  // 2. Attach the monitor to the prompt box (now, and whenever the page changes
  //    - these chat apps re-render their input box often).
  const attachIfFound = () => {
    const p = getPromptElement()
    if (p && prefs.redactorEnabled) startMonitoring(p)
    else if (!prefs.redactorEnabled) stopMonitoring()
  }

  loadSettings().then(() => {
    setUiVisible(prefs.redactorEnabled)

    attachIfFound()
    const observer = new MutationObserver(attachIfFound)
    observer.observe(document.body, { childList: true, subtree: true })
  })

  // 3. React to settings saved in the popup.
  watchSettingsChanges()

  // 4. Follow the user's focus between prompt boxes (e.g. edit-message boxes).
  document.addEventListener("focusin", (event) => {
    if (isPromptCandidate(event.target as Element)) {
      ui.lastPromptEl = event.target as HTMLElement
      if (prefs.redactorEnabled) startMonitoring(ui.lastPromptEl)
    }
  })

  // Rare: script ran before <body> existed.
  if (!document.body) {
    document.addEventListener("DOMContentLoaded", () => {
      startAssistantObserver()
      ensureControls()
      attachIfFound()
    })
  }
}
