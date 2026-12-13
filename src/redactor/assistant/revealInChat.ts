// ROLE: the "Real values" switch in the footer. When it is on, every placeholder
// shown in the conversation (the user's messages and the AI's replies) is
// replaced ON SCREEN by the value it stands for. Off puts the placeholders back.
//
// Only the text of existing text nodes changes, never the page's HTML, so the
// site keeps working and still stores the placeholders. The prompt box and
// VamiGuard's own UI are never touched, so a real value can never be sent by
// mistake. Replaced values get a soft teal underline through the CSS Custom
// Highlight API (ui/styles.ts: ::highlight(vamisec-revealed)).
// Mappings only live while the page is open: after a reload, older
// placeholders stay as they are.

import { LIST_ID, PLACEHOLDER_REGEX } from "../config"
import { mappingByPlaceholder, ui } from "../state"

const HIGHLIGHT_NAME = "vamisec-revealed"

// Each text node we changed: its text before (to switch back) and after (to
// know whether the site has rewritten it since).
const changed = new Map<Text, { before: string; after: string }>()

// Never touch editable areas (the prompt box) or VamiGuard's own UI.
const SKIP = `[contenteditable="true"], textarea, input, #${LIST_ID}, .vamisec-badge-container`

// The CSS Custom Highlight API is newer than this project's TypeScript DOM
// types, so describe the small part we use.
interface HighlightLike {
  add(range: Range): void
  clear(): void
}
type HighlightCtor = new () => HighlightLike

// Our named highlight, created on first use (null if the browser lacks the API).
const highlight = (): HighlightLike | null => {
  const Ctor = (globalThis as { Highlight?: HighlightCtor }).Highlight
  const registry = (CSS as unknown as { highlights?: Map<string, HighlightLike> })
    .highlights
  if (!Ctor || !registry) return null
  let hl = registry.get(HIGHLIGHT_NAME)
  if (!hl) {
    hl = new Ctor()
    registry.set(HIGHLIGHT_NAME, hl)
  }
  return hl
}

// Replaces the known placeholders of one text node and underlines the values.
const revealNode = (node: Text) => {
  const parent = node.parentElement
  if (!parent || parent.closest(SKIP)) return
  const text = node.data
  const spans: [number, number][] = []
  let out = ""
  let last = 0
  for (const m of text.matchAll(new RegExp(PLACEHOLDER_REGEX.source, "g"))) {
    const value = mappingByPlaceholder.get(m[0])
    if (value === undefined) continue // unknown here (e.g. from before a reload)
    out += text.slice(last, m.index)
    spans.push([out.length, out.length + value.length])
    out += value
    last = (m.index ?? 0) + m[0].length
  }
  if (spans.length === 0) return
  out += text.slice(last)

  changed.set(node, { before: text, after: out })
  node.data = out
  const hl = highlight()
  for (const [start, end] of spans) {
    const range = new Range()
    range.setStart(node, start)
    range.setEnd(node, end)
    hl?.add(range)
  }
}

// Reveals every placeholder under `root` (or `root` itself if it is text).
// Does nothing while the switch is off.
export const revealIn = (root: Node) => {
  if (!ui.chatRevealed) return
  if (root.nodeType === Node.TEXT_NODE) {
    revealNode(root as Text)
    return
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    PLACEHOLDER_REGEX.lastIndex = 0 // the regex is global: reset before each test
    if (PLACEHOLDER_REGEX.test(n.nodeValue ?? "")) nodes.push(n as Text)
  }
  PLACEHOLDER_REGEX.lastIndex = 0
  nodes.forEach(revealNode)
}

// The footer switch: on = real values everywhere, off = placeholders back.
export const setChatReveal = (on: boolean) => {
  ui.chatRevealed = on
  if (on) {
    revealIn(document.body)
    return
  }
  // Put back only the text we wrote; a node the site rewrote is left alone.
  for (const [node, { before, after }] of changed)
    if (node.isConnected && node.data === after) node.data = before
  changed.clear()
  highlight()?.clear()
}
