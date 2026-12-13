// ROLE: draw a soft gray rounded BADGE behind each redaction placeholder
// (<EMAIL_1>, <PHONE_1>, ...) in the prompt box, so they stand out from the text.
//
// How: the badges are small absolutely-positioned <div>s in a layer of our own
// (appended to <body>), placed over the text with the position of a DOM Range.
// They are translucent and ignore the mouse, so the text stays readable and
// clickable. The editor's own HTML is never touched, so the host editor
// (ChatGPT, Claude, Gemini...) cannot be confused by it.
//
// The look (gray, rounded corners, thin edge; orange for values to check)
// lives in ui/styles.ts (.vamisec-chip). Rich editors only: a plain <textarea> has no text nodes.

import { reviewPlaceholders, ui } from "../state"
import { findSpans } from "./placeholderGuard"

// What we keep about the badges (stored in `ui.placeholderChips`).
export interface PlaceholderChips {
  layer: HTMLDivElement // holds every badge
  items: { range: Range; el: HTMLDivElement }[] // a Range follows its text node
}

// Breathing room around the text, in px.
const PAD_X = 4
const PAD_Y = 1

// Our layer in <body>, created on first use.
const ensureLayer = (): PlaceholderChips | null => {
  if (!document.body) return null
  if (ui.placeholderChips && document.body.contains(ui.placeholderChips.layer))
    return ui.placeholderChips

  const layer = document.createElement("div")
  layer.className = "vamisec-chips"
  layer.setAttribute("aria-hidden", "true")
  document.body.appendChild(layer)
  ui.placeholderChips = { layer, items: [] }
  return ui.placeholderChips
}

// Re-finds the placeholders in the prompt box and creates one badge for each.
// Called after every scan of the box: placeholders are few, so rebuilding is
// simpler (and safer) than diffing.
export const updatePlaceholderChips = (el: HTMLElement) => {
  if (el instanceof HTMLTextAreaElement) {
    clearPlaceholderChips()
    return
  }
  const chips = ensureLayer()
  if (!chips) return

  chips.layer.replaceChildren()
  chips.items = findSpans(el).flatMap((span) => {
    if (!span.node) return []
    const range = new Range()
    range.setStart(span.node, span.start)
    range.setEnd(span.node, span.end)
    const chip = document.createElement("div")
    chip.className = "vamisec-chip"
    // Orange: Layer 3 hid it without being sure (the user is asked to check it).
    if (reviewPlaceholders.has(span.node.data.slice(span.start, span.end)))
      chip.classList.add("review")
    chip.style.display = "none" // shown by positionPlaceholderChips
    chips.layer.appendChild(chip)
    return [{ range, el: chip }]
  })
  positionPlaceholderChips(el)
}

// The part of the box really on screen. The editor often grows with its text
// while an ancestor scrolls, so intersect with every ancestor that clips.
const visibleBox = (el: HTMLElement) => {
  let { top, left, bottom, right } = el.getBoundingClientRect()
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const cs = window.getComputedStyle(a)
    if (cs.overflowX === "visible" && cs.overflowY === "visible") continue
    const r = a.getBoundingClientRect()
    top = Math.max(top, r.top)
    bottom = Math.min(bottom, r.bottom)
    left = Math.max(left, r.left)
    right = Math.min(right, r.right)
  }
  return { top, left, bottom, right }
}

// Puts each badge back over its text. Cheap: called on every animation frame
// (from the monitor loop) so the badges follow typing, scrolling and resizing.
export const positionPlaceholderChips = (el: HTMLElement | null) => {
  const chips = ui.placeholderChips
  if (!chips || !el) return

  // Same light / dark palette as the footer.
  const theme = ui.monitorFooter?.root.getAttribute("data-theme")
  if (theme && chips.layer.getAttribute("data-theme") !== theme)
    chips.layer.setAttribute("data-theme", theme)

  const box = visibleBox(el) // badges scrolled out of the box are hidden...
  // ...and one cut by its edge is cut exactly like the text under it.
  chips.layer.style.clipPath = `inset(${box.top}px ${window.innerWidth - box.right}px ${window.innerHeight - box.bottom}px ${box.left}px)`
  for (const { range, el: chip } of chips.items) {
    const rect = range.getBoundingClientRect()
    const visible = rect.width > 0 && rect.bottom > box.top && rect.top < box.bottom
    chip.style.display = visible ? "block" : "none"
    if (!visible) continue
    chip.style.left = `${rect.left - PAD_X}px`
    chip.style.top = `${rect.top - PAD_Y}px`
    chip.style.width = `${rect.width + 2 * PAD_X}px`
    chip.style.height = `${rect.height + 2 * PAD_Y}px`
  }
}

// ─── Underlines under the values still readable in the prompt ──────────────
//
// Blue = sensitive, orange = Layer 3 is not sure (to check). Drawn with the CSS
// Custom Highlight API (::highlight in ui/styles.ts): nothing is added to the
// editor's HTML. Rich editors only; a value split across text nodes is skipped.

const SURE_HIGHLIGHT = "vamisec-sensitive"
const CHECK_HIGHLIGHT = "vamisec-check"

// The Highlight API is newer than this project's TypeScript DOM types.
interface HighlightLike {
  add(range: Range): void
}
type HighlightCtor = new () => HighlightLike
const highlightApi = () => {
  const Ctor = (globalThis as { Highlight?: HighlightCtor }).Highlight
  const registry = (CSS as unknown as { highlights?: Map<string, HighlightLike> })
    .highlights
  return Ctor && registry ? { Ctor, registry } : null
}

// Underlines every finding still in the box. Called after every scan. The
// ranges are also kept in ui.sensitiveRanges, so a selection can tell whether
// it touches a value that is already detected (ui/selectionHide.ts).
export const underlineSensitive = (
  el: HTMLElement,
  findings: { value: string; sure: boolean; types: { type: string }[] }[]
) => {
  const ranges: typeof ui.sensitiveRanges = []
  if (!(el instanceof HTMLTextAreaElement) && findings.length > 0) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const node = n as Text
      for (const f of findings) {
        if (!f.value) continue
        for (let i = node.data.indexOf(f.value); i !== -1; i = node.data.indexOf(f.value, i + f.value.length)) {
          const range = new Range()
          range.setStart(node, i)
          range.setEnd(node, i + f.value.length)
          ranges.push({ range, type: f.types[0]?.type ?? "", value: f.value, sure: f.sure })
        }
      }
    }
  }
  ui.sensitiveRanges = ranges
  const api = highlightApi()
  if (!api) return
  const sure = new api.Ctor()
  const check = new api.Ctor()
  for (const r of ranges) (r.sure ? sure : check).add(r.range)
  api.registry.set(SURE_HIGHLIGHT, sure)
  api.registry.set(CHECK_HIGHLIGHT, check)
}

// Removes the underlines (when we stop watching the prompt box).
export const clearUnderlines = () => {
  ui.sensitiveRanges = []
  const api = highlightApi()
  api?.registry.delete(SURE_HIGHLIGHT)
  api?.registry.delete(CHECK_HIGHLIGHT)
}

// Removes every badge (used when we stop watching the prompt box).
export const clearPlaceholderChips = () => {
  ui.placeholderChips?.layer.remove()
  ui.placeholderChips = null
}
