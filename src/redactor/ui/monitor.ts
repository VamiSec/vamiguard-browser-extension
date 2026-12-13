// ROLE: LIVE MONITORING of the prompt box - the heart of the visible UI.
//
// While the user types we re-scan the text, then draw around the box:
//   - a STATE BORDER on its top and sides: teal = nothing left to protect,
//     yellow = sensitive values remain;
//   - the FOOTER right under it: status line + one Redact / Restore button.
// We also keep the placeholders in the box atomic (placeholderGuard.ts) and
// give them a gray badge (highlights.ts).
//
// Flow: startMonitoring(promptEl) -> listen for typing -> checkAndAlert() ->
//       runPipeline() (layers 1 -> 2 -> 3) -> renderState().   stopMonitoring() undoes all of it.
// Position: a requestAnimationFrame loop runs updateMonitorPosition(), so the
//       border, footer and badges follow the page while it scrolls or resizes.

import { handleRedactClick, handleRestoreClick } from "../actions"
import { setChatReveal } from "../assistant/revealInChat"
import { BADGE_CONTAINER_ID, PLACEHOLDER_REGEX, type PlaceholderType } from "../config"
import { getPromptText } from "../prompt/readPrompt"
import { padPlaceholders } from "../layers/decision/restore"
import { NER_TYPES, nerStatus } from "../layers/ner/scan"
import type { DecidedFinding } from "../layers/decision/decide"
import { runPipeline, runPipelineNow } from "../layers/pipeline"
import { prefs, reviewPlaceholders, ui } from "../state"
import { createFooter, renderFooter } from "./footer"
import {
  clearPlaceholderChips,
  clearUnderlines,
  positionPlaceholderChips,
  underlineSensitive,
  updatePlaceholderChips
} from "./highlights"
import { attachPlaceholderGuard } from "./placeholderGuard"
import { renderModelChip, startModelStatus, stopModelStatus, toggleModelMenu } from "./modelStatus"
import { openReviewCard, placeReviewCard, removeReviewCard, renderReviewCard } from "./reviewCard"
import { getSiteConfig } from "./siteConfig"
import { findVisualContainer } from "./visualContainer"

// ─── Layout constants ────────────────────────────────────────────────────────

const BORDER_W = 2 // state border width in px: keep equal to ui/styles.ts
const FOOTER_FALLBACK_H = 44 // footer height to assume before it can be measured
const GAP_BELOW_FOOTER = 8 // space between the footer and the platform's own toolbar

// ─── Creating the border and the footer ──────────────────────────────────────

// Creates the state-border <div> and the footer. Safe to call repeatedly: it
// does nothing if they already exist.
const createMonitorOverlay = () => {
  if (!document.body) return
  if (ui.monitorOverlay && ui.monitorBadge) return

  ui.monitorOverlay = document.createElement("div")
  ui.monitorOverlay.className = "vamisec-overlay idle"
  document.body.appendChild(ui.monitorOverlay)

  // One action button: the existing "Redact All" while values remain, the
  // existing "Restore All" once everything is redacted.
  const footer = createFooter({
    onRedact: handleRedactClick,
    onRestore: handleRestoreClick,
    onToggleReveal: setChatReveal,
    onOpenReview: openReviewCard,
    onOpenModelMenu: toggleModelMenu
  })
  ui.monitorFooter = footer
  ui.monitorBadge = footer.text // status.ts writes its messages here
  document.body.appendChild(footer.root)
}

// ─── Making room for the footer (sites with reserveSpace in siteConfig.ts) ───

// Reserve space for the footer right under the input card and square the card's
// bottom corners so they meet the footer cleanly. The platform's own toolbar
// (Choose project / Files / ...) hangs from the bottom of the card's container,
// so growing that container pushes the toolbar down by itself; in a
// conversation the card moves up instead of the footer leaving the window.
const reserveSpaceForFooter = (card: HTMLElement, footerHeight: number) => {
  if (!getSiteConfig().reserveSpace) return
  const wanted = `${footerHeight + GAP_BELOW_FOOTER}px`
  if (!card.classList.contains("vamisec-squared")) {
    card.dataset.vamisecMargin = card.style.marginBottom // the page's own value
    card.classList.add("vamisec-squared")
  }
  // Re-asserted every frame: the page may rewrite the card's style when it re-renders.
  if (card.style.marginBottom !== wanted) card.style.marginBottom = wanted
}

// Undo reserveSpaceForFooter and leave the page exactly as we found it.
const releaseSpaceForFooter = (card: HTMLElement | null) => {
  if (!card || !card.classList.contains("vamisec-squared")) return
  card.classList.remove("vamisec-squared")
  card.style.marginBottom = card.dataset.vamisecMargin ?? ""
  delete card.dataset.vamisecMargin
}

// ─── Positioning (runs every animation frame) ────────────────────────────────

// A single-row input (e.g. while dictating) is only ~44px high, with ~4px of
// padding around the host's round buttons. A border drawn on the card's own edge
// would cover half of that, so there it is drawn OUTSIDE the card, and the footer
// is widened by the same amount. Taller cards keep the border on their own edge.
const outsetFor = (compact: boolean) => (compact ? BORDER_W : 0)

// Puts the state border over the card: same box and same rounded top corners
// (the bottom corners are always square, in styles.ts).
const placeBorder = (
  border: HTMLElement,
  card: HTMLElement,
  rect: DOMRect,
  compact: boolean
) => {
  const bw = outsetFor(compact)
  const cs = window.getComputedStyle(card)

  border.style.left = `${rect.left - bw}px`
  border.style.top = `${rect.top - bw}px`
  border.style.width = `${rect.width + 2 * bw}px`
  border.style.height = `${rect.height + bw}px`
  // Outside the card the corners must grow by the border width to stay concentric.
  border.style.borderRadius = compact
    ? `${parseFloat(cs.borderTopLeftRadius) + bw}px ${parseFloat(cs.borderTopRightRadius) + bw}px 0px 0px`
    : cs.borderRadius || "16px"
}

// Puts the footer right under the card: same left edge, same width (plus the
// border outset), slimmer when the card is a single row.
const placeFooter = (
  footer: HTMLElement,
  card: HTMLElement,
  rect: DOMRect,
  compact: boolean
) => {
  const bw = outsetFor(compact)
  footer.style.left = `${rect.left - bw}px`
  footer.style.top = `${rect.bottom}px`
  footer.style.width = `${rect.width + 2 * bw}px`

  const density = compact ? "compact" : "regular"
  if (footer.dataset.density !== density) footer.dataset.density = density

  reserveSpaceForFooter(card, footer.offsetHeight || FOOTER_FALLBACK_H)
}

// Some sites fade or slide their card in after a reload (Gemini). While the card
// is still hidden or (nearly) transparent, hide ours too so it never shows alone.
const isCardShown = (card: HTMLElement) => {
  let opacity = 1
  for (let el: HTMLElement | null = card; el && el !== document.body; el = el.parentElement) {
    const cs = window.getComputedStyle(el)
    if (cs.visibility === "hidden" || cs.display === "none") return false
    opacity *= parseFloat(cs.opacity)
  }
  return opacity > 0.5
}

// Keeps the border, the footer and the placeholder badges glued to the prompt box.
const updateMonitorPosition = () => {
  if (!ui.monitorContainer || !ui.monitorOverlay || !ui.monitorBadge) return
  if (!document.contains(ui.monitorContainer)) return

  const rect = ui.monitorContainer.getBoundingClientRect()
  const shown = isCardShown(ui.monitorContainer)
  for (const el of [ui.monitorOverlay, ui.monitorFooter?.root, ui.placeholderChips?.layer, ui.reviewCard])
    if (el) el.style.visibility = shown ? "" : "hidden"
  if (!shown) return
  const compact = rect.height < getSiteConfig().compactBelowPx

  placeBorder(ui.monitorOverlay, ui.monitorContainer, rect, compact)
  positionPlaceholderChips(ui.monitoredPromptEl)
  placeReviewCard(rect)
  if (ui.monitorFooter)
    placeFooter(ui.monitorFooter.root, ui.monitorContainer, rect, compact)
}

// ─── Drawing the state ───────────────────────────────────────────────────────

// Draws the footer and the border for what is in the box right now:
// teal border = nothing left to protect, yellow border = values remain.
const renderState = (
  hasText: boolean,
  remaining: number,
  redacted: number,
  toCheck: number,
  namesUnchecked = false
) => {
  if (!ui.monitorOverlay || !ui.monitorFooter) return
  renderFooter(ui.monitorFooter, { hasText, remaining, redacted, toCheck, namesUnchecked })
  renderModelChip() // hidden in Regex only
  const alert = remaining > 0
  ui.monitorOverlay.classList.toggle("alert", alert)
  ui.monitorOverlay.classList.toggle("idle", !alert)
}

// ─── Scanning ────────────────────────────────────────────────────────────────

// While the model downloads or loads, Enhanced silently works as Regex only
// (decided 2026-11-01). Look again every few seconds so names get underlined
// as soon as the model is ready, even if the user stopped typing.
const NER_RETRY_MS = 3000
// Above this many words, live scans don't call the model: it takes ~8 s at
// 150 words on 1 thread and grows with the text (docs/sprint-2/thu-22-oct-
// measure-gliner-in-browser.md). The Redact button still runs it.
const LIVE_NER_MAX_WORDS = 150
let nerRetry = 0

// <PERSON_3> -> "PERSON"
const typeOf = (placeholder: string) =>
  (placeholder.match(/^<(.+)_\d+>$/)?.[1] ?? "") as PlaceholderType

// Reads the prompt right now, runs the layers (Layer 1, Layer 2 in Enhanced
// mode, then Layer 3) and updates the border, footer and badges. Values already
// turned into placeholders are not counted.
export const checkAndAlert = async () => {
  const promptEl = ui.monitoredPromptEl
  if (!promptEl || !document.contains(promptEl)) return
  const text = getPromptText(promptEl)
  const scanId = ++ui.scanId
  const hasText = text.trim().length > 0
  const enhanced = prefs.protectionMode === "enhanced"
  // Long text: the live scan skips the model (Redact still runs it).
  if (enhanced && text.trim().split(/\s+/).length > LIVE_NER_MAX_WORDS) {
    draw(promptEl, text, runPipelineNow(padPlaceholders(text)), true, true)
    return
  }
  // Enhanced: draw at once with Layer 1 and the model's last answer, then
  // again when the model answers (~2 s). Without this, the footer kept the
  // old count for seconds after Redact.
  if (enhanced && hasText) draw(promptEl, text, runPipelineNow(padPlaceholders(text)), false)
  const decided = hasText ? await runPipeline(padPlaceholders(text)) : []
  // The user kept typing while Layer 2 worked: a newer scan will draw.
  if (scanId !== ui.scanId || ui.monitoredPromptEl !== promptEl) return
  draw(promptEl, text, decided, true)
}

// Updates the border, footer, badges and underlines for `decided`.
// `final`: the model's answer for this text is in (or Layer 2 is off).
// `namesUnchecked`: long text, the model was skipped (Redact stays clickable).
const draw = (
  promptEl: HTMLElement,
  text: string,
  decided: DecidedFinding[],
  final: boolean,
  namesUnchecked = false
) => {
  const placeholders: string[] = text.match(PLACEHOLDER_REGEX) || []
  const unique = [...new Set(placeholders)]
  const enhanced = prefs.protectionMode === "enhanced"
  if (enhanced) ui.modeNoticeClosed = false // ready for the next switch to Regex only
  // Hidden values the user is asked about (human in the loop):
  //   Enhanced    values Layer 3 hid without being sure
  //   Regex only  values Enhanced hid (names, addresses...) that are still hidden
  const reviewHidden = enhanced ? unique.filter((ph) => reviewPlaceholders.has(ph)) : []
  const enhancedOff = enhanced ? [] : unique.filter((ph) => NER_TYPES.includes(typeOf(ph)))
  const toCheck = enhanced
    ? decided.filter((f) => !f.sure).length + reviewHidden.length
    : enhancedOff.length
  if (final) {
    window.clearTimeout(nerRetry)
    if (enhanced && text.trim() && (nerStatus === "downloading" || nerStatus === "loading")) {
      nerRetry = window.setTimeout(checkAndAlert, NER_RETRY_MS)
    }
  }
  renderState(text.trim().length > 0, decided.length, placeholders.length, toCheck, namesUnchecked)
  updatePlaceholderChips(promptEl) // gray badges behind <EMAIL_1>... (orange: to check)
  underlineSensitive(promptEl, decided) // blue / orange under the values still readable
  renderReviewCard({ toCheck: reviewHidden, enhancedOff }, () => void checkAndAlert())
}

// ─── Start / stop ────────────────────────────────────────────────────────────

// Begin watching this prompt box. No-op if we already watch it.
export const startMonitoring = (promptEl: HTMLElement) => {
  if (!prefs.redactorEnabled) {
    stopMonitoring()
    return
  }
  if (ui.monitoredPromptEl === promptEl) return
  stopMonitoring()

  ui.monitoredPromptEl = promptEl
  ui.monitorContainer = findVisualContainer(promptEl)
  // Placeholders (<EMAIL_1>...) cannot be edited piece by piece in this box.
  ui.placeholderGuardOff = attachPlaceholderGuard(promptEl)
  createMonitorOverlay()
  startModelStatus() // footer chip: is Layer 2's model there?
  updateMonitorPosition()

  // Re-scan 150ms after the user stops typing / pasting / cutting.
  let timer: number | null = null
  const scheduleScan = () => {
    if (timer) window.clearTimeout(timer)
    timer = window.setTimeout(checkAndAlert, 150)
  }

  // Any of these events means the text may have changed.
  promptEl.addEventListener("input", scheduleScan)
  promptEl.addEventListener("keydown", scheduleScan)
  promptEl.addEventListener("keyup", scheduleScan)
  promptEl.addEventListener("paste", scheduleScan)
  promptEl.addEventListener("cut", scheduleScan)

  // Also catches changes made by the page's own code (not by the user).
  const mo = new MutationObserver(scheduleScan)
  mo.observe(promptEl, { characterData: true, childList: true, subtree: true })

  // Keep the border, footer and badges in place while the page scrolls / resizes.
  const startUpdateLoop = () => {
    updateMonitorPosition()
    ui.updateLoop = requestAnimationFrame(startUpdateLoop)
  }
  if (ui.updateLoop) cancelAnimationFrame(ui.updateLoop)
  ui.updateLoop = requestAnimationFrame(startUpdateLoop)

  setTimeout(checkAndAlert, 100)
}

// Stop watching and remove everything we drew around the prompt box.
export const stopMonitoring = () => {
  ui.placeholderGuardOff?.()
  ui.placeholderGuardOff = null
  clearPlaceholderChips()
  clearUnderlines()
  stopModelStatus()
  removeReviewCard()
  ui.monitoredPromptEl = null
  releaseSpaceForFooter(ui.monitorContainer) // give the page its margin and corners back
  ui.monitorContainer = null
  if (ui.updateLoop) {
    cancelAnimationFrame(ui.updateLoop)
    ui.updateLoop = null
  }
  if (ui.monitorOverlay && ui.monitorOverlay.parentElement) {
    ui.monitorOverlay.parentElement.removeChild(ui.monitorOverlay)
    ui.monitorOverlay = null
  }
  const footerEl = document.getElementById(BADGE_CONTAINER_ID)
  if (footerEl && footerEl.parentElement)
    footerEl.parentElement.removeChild(footerEl)
  ui.monitorBadge = null
  ui.monitorFooter = null
}
