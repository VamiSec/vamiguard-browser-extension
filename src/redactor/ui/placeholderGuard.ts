// ROLE: make redaction placeholders (<EMAIL_1>, <PHONE_1>, ...) behave like ONE
// character in the prompt box, so the user cannot edit them piece by piece.
//
// Why: "Restore" and the AI-reply restore both look the placeholder up by its exact
// text. If someone turns <EMAIL_1> into <EMAIL_9> or <EMAIL_, the original value
// can no longer be found.
//
// We cannot truly LOCK text inside a host editor (ChatGPT, Claude and Gemini
// own their DOM, and inserting HTML chips would corrupt their state). So the
// guard only steers the caret and the selection, never the page's HTML:
//   - a caret in the middle of a placeholder jumps to its nearest edge;
//   - a selection that cuts a placeholder is widened to cover all of it;
//   - Backspace / Delete next to a placeholder removes the WHOLE placeholder;
//   - Left / Right arrows jump over a placeholder in one step.
// Removing a placeholder entirely stays possible on purpose (the value is then
// gone from the message, which is safe).
//
// Safety first: the guard does nothing during IME composition, and any error is
// swallowed so the host editor always keeps working. Known limit: a word-wise
// delete (Ctrl+Backspace) that starts away from a placeholder can still clip one.

import { PLACEHOLDER_REGEX } from "../config"
import { getSiteConfig } from "./siteConfig"

// The guard can be switched off for one site with `guard: false` in siteConfig.ts.

// A placeholder's position: `node` is the text node holding it (null for a
// <textarea>, where offsets refer to the whole value).
export interface Span {
  node: Text | null
  start: number
  end: number
}

// ─── Finding placeholders ────────────────────────────────────────────────────

// A fresh regex each time: PLACEHOLDER_REGEX is global and keeps a lastIndex.
const placeholderRegex = () => new RegExp(PLACEHOLDER_REGEX.source, "g")

export const findSpans = (el: HTMLElement): Span[] => {
  const spans: Span[] = []
  if (el instanceof HTMLTextAreaElement) {
    for (const m of el.value.matchAll(placeholderRegex()))
      spans.push({ node: null, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
    return spans
  }
  // Rich editor: look inside each text node. A placeholder split across several
  // nodes is not protected (we leave the editor alone rather than guess).
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text
    for (const m of node.data.matchAll(placeholderRegex()))
      spans.push({ node, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  }
  return spans
}

// Is `offset` strictly inside the placeholder (not on one of its edges)?
const isInside = (span: Span, offset: number) => offset > span.start && offset < span.end

// ─── Selection helpers ───────────────────────────────────────────────────────

// The page selection, only if it lies entirely within the editor.
const selectionIn = (el: HTMLElement): Selection | null => {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  return el.contains(range.startContainer) && el.contains(range.endContainer) ? sel : null
}

const nearestEdge = (span: Span, offset: number) =>
  offset - span.start <= span.end - offset ? span.start : span.end

// Moves a caret or selection that touches the inside of a placeholder to its edges.
const snapSelection = (el: HTMLElement) => {
  const spans = findSpans(el)
  if (spans.length === 0) return

  if (el instanceof HTMLTextAreaElement) {
    let start = el.selectionStart
    let end = el.selectionEnd
    const collapsed = start === end
    for (const sp of spans) {
      if (collapsed && isInside(sp, start)) start = end = nearestEdge(sp, start)
      else if (!collapsed) {
        if (isInside(sp, start)) start = sp.start
        if (isInside(sp, end)) end = sp.end
      }
    }
    if (start !== el.selectionStart || end !== el.selectionEnd)
      el.setSelectionRange(start, end, el.selectionDirection ?? "none")
    return
  }

  const sel = selectionIn(el)
  if (!sel) return
  const range = sel.getRangeAt(0)
  const sNode = range.startContainer
  const eNode = range.endContainer
  let sOff = range.startOffset
  let eOff = range.endOffset

  for (const sp of spans) {
    if (range.collapsed) {
      if (sNode === sp.node && isInside(sp, sOff)) sOff = eOff = nearestEdge(sp, sOff)
    } else {
      if (sNode === sp.node && isInside(sp, sOff)) sOff = sp.start
      if (eNode === sp.node && isInside(sp, eOff)) eOff = sp.end
    }
  }
  if (sOff === range.startOffset && eOff === range.endOffset) return

  if (range.collapsed) {
    sel.collapse(sNode, sOff)
    return
  }
  // Keep the selection's direction: the anchor stays where the user put it.
  const backward =
    sel.anchorNode === range.endContainer && sel.anchorOffset === range.endOffset
  if (backward) sel.setBaseAndExtent(eNode, eOff, sNode, sOff)
  else sel.setBaseAndExtent(sNode, sOff, eNode, eOff)
}

// ─── Keyboard ────────────────────────────────────────────────────────────────

// Deletes one placeholder in a single step, through the browser's own "delete"
// command so the editor sees a normal edit and Ctrl+Z still works.
const removeSpan = (el: HTMLElement, span: Span) => {
  const range = document.createRange()
  if (el instanceof HTMLTextAreaElement) {
    el.setSelectionRange(span.start, span.end)
  } else if (span.node) {
    range.setStart(span.node, span.start)
    range.setEnd(span.node, span.end)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  }
  if (document.execCommand("delete")) return

  // Fallback if the command is refused: edit directly and tell the page.
  if (el instanceof HTMLTextAreaElement) el.setRangeText("", span.start, span.end, "end")
  else range.deleteContents()
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

const handleKeyDown = (el: HTMLElement, e: KeyboardEvent) => {
  if (e.isComposing) return // never interfere with IME composition
  const isDelete = e.key === "Backspace" || e.key === "Delete"
  const isArrow = e.key === "ArrowLeft" || e.key === "ArrowRight"
  if (!isDelete && !isArrow) return
  if (isArrow && (e.ctrlKey || e.metaKey || e.altKey)) return

  const spans = findSpans(el)
  if (spans.length === 0) return

  // Where is the caret (or, with Shift+arrow, the moving end of the selection)?
  let node: Node | null = null
  let offset = 0
  let collapsed = true
  if (el instanceof HTMLTextAreaElement) {
    collapsed = el.selectionStart === el.selectionEnd
    offset = el.selectionDirection === "backward" ? el.selectionStart : el.selectionEnd
  } else {
    const sel = selectionIn(el)
    if (!sel) return
    collapsed = sel.isCollapsed
    node = sel.focusNode
    offset = sel.focusOffset
    if (!(node instanceof Text)) return
  }

  const right = e.key === "ArrowRight" || e.key === "Delete"
  // The placeholder that touches the caret on the side we are moving towards.
  const span = spans.find(
    (sp) => sp.node === node && (right ? offset === sp.start : offset === sp.end)
  )
  if (!span) return

  if (isDelete) {
    if (!collapsed) return // a real selection is already widened by snapSelection
    e.preventDefault()
    e.stopImmediatePropagation() // keep the editor's own key handlers out of it
    removeSpan(el, span)
    return
  }

  // Arrow keys: jump over the whole placeholder.
  if (!e.shiftKey && !collapsed) return // the browser collapses the selection itself
  const target = right ? span.end : span.start
  e.preventDefault()
  e.stopImmediatePropagation()
  if (el instanceof HTMLTextAreaElement) {
    if (!e.shiftKey) el.setSelectionRange(target, target)
    return
  }
  const sel = selectionIn(el)
  if (!sel || !node) return
  if (e.shiftKey) sel.extend(node, target)
  else sel.collapse(node, target)
}

// ─── Public API ──────────────────────────────────────────────────────────────

// Starts guarding the prompt box `el`. Returns a function that stops the guard.
export const attachPlaceholderGuard = (el: HTMLElement): (() => void) => {
  if (!getSiteConfig().guard) return () => {}

  // Every handler is wrapped so an unexpected page state can never break typing.
  const safely =
    <T extends Event>(fn: (event: T) => void) =>
    (event: T) => {
      try {
        fn(event)
      } catch {
        /* leave the editor alone */
      }
    }

  const onKeyDown = safely<KeyboardEvent>((e) => handleKeyDown(el, e))
  const onSnap = safely<Event>(() => {
    if (document.activeElement === el || el.contains(document.activeElement))
      snapSelection(el)
  })

  // Capture phase: we run before the editor's own key handlers.
  el.addEventListener("keydown", onKeyDown, true)
  el.addEventListener("keyup", onSnap)
  el.addEventListener("mouseup", onSnap)
  document.addEventListener("selectionchange", onSnap)

  return () => {
    el.removeEventListener("keydown", onKeyDown, true)
    el.removeEventListener("keyup", onSnap)
    el.removeEventListener("mouseup", onSnap)
    document.removeEventListener("selectionchange", onSnap)
  }
}
