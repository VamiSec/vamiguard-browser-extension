// ROLE: the "Mappings" panel on the right of the page.
//
// Closed: a small square button with the VamiGuard logo, a count badge and the
// word "Mappings". Open: a compact card with one collapsible group per type
// (Phone numbers 3, Emails 1, ...); a group lists each placeholder and the value
// behind it (masked until the user clicks "Show values"), each with a Restore
// button that puts that ONE original value back into the prompt. Closing the
// panel never restores or deletes anything. It never opens by itself: after a
// Redact the tab pops and shows "4 values saved in Mappings" for a moment.
// Colours follow the popup's System / Light / Dark choice (ui/theme.ts).

import { LIST_ID, PLACEHOLDER_REGEX } from "../config"
import { escapeRegExp } from "../layers/rules/customPatterns"
import { getPromptElement } from "../prompt/findPrompt"
import { getPromptText } from "../prompt/readPrompt"
import {
  clearStoredState,
  getStoredOriginal,
  getStoredRedacted,
  setStoredState
} from "../prompt/storedState"
import { setPromptText } from "../prompt/writePrompt"
import { freePlaceholder } from "../layers/decision/placeholders"
import { mappingByPlaceholder, reviewPlaceholders, ui } from "../state"
import { buildLogo } from "./footer"
import { updateStatus } from "./status"
import { startThemeSync } from "./theme"

const TOGGLE_SELECTOR = ".vamisec-panel-toggle"

// ─── Restore one value ───────────────────────────────────────────────────────

// Restores ONE placeholder in the prompt box (the Restore button on a row).
export const restoreSinglePlaceholder = (placeholder: string) => {
  const promptEl = getPromptElement()
  if (!promptEl) {
    updateStatus("No prompt box found")
    return
  }

  const currentText = getPromptText(promptEl)
  const original = mappingByPlaceholder.get(placeholder)
  if (!original) {
    updateStatus("Placeholder not found")
    return
  }
  if (!currentText.includes(placeholder)) {
    updateStatus("Placeholder not in prompt")
    return
  }

  const placeholderRegex = new RegExp(escapeRegExp(placeholder), "g")
  const newText = currentText.replace(placeholderRegex, original)
  setPromptText(promptEl, newText)

  freePlaceholder(placeholder)
  reviewPlaceholders.delete(placeholder)

  const storedOriginal = getStoredOriginal(promptEl)
  const storedRedacted = getStoredRedacted(promptEl)
  if (storedOriginal && storedRedacted) {
    setStoredState(promptEl, {
      original: storedOriginal.replace(placeholderRegex, original),
      redacted: storedRedacted.replace(placeholderRegex, original),
      state: "redacted"
    })
  } else {
    clearStoredState(promptEl)
  }

  const remainingPlaceholders = newText.match(PLACEHOLDER_REGEX) || []
  updateRedactionList(remainingPlaceholders)
  updateStatus(`Restored ${placeholder}`)
}

// ─── Small DOM helpers ───────────────────────────────────────────────────────

const SVG_NS = "http://www.w3.org/2000/svg"

// A 24px outline icon drawn with currentColor (same style as the footer icons).
const icon = (paths: string[]) => {
  const svg = document.createElementNS(SVG_NS, "svg")
  const attrs: Record<string, string> = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false"
  }
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v)
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, "path")
    p.setAttribute("d", d)
    svg.append(p)
  }
  return svg
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
) => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const ICONS = {
  undo: ["M9 14l-4-4 4-4", "M5 10h11a4 4 0 1 1 0 8h-1"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  eye: [
    "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z",
    "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z"
  ],
  eyeOff: [
    "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z",
    "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
    "M4 4l16 16"
  ],
  mail: ["M4 6h16v12H4z", "M4 7l8 6 8-6"],
  phone: [
    "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
    "M11 18h2"
  ],
  card: ["M3 6h18v12H3z", "M3 10h18"],
  lock: ["M6 11h12v9H6z", "M9 11V8a3 3 0 0 1 6 0v3"],
  id: ["M4 5h16v14H4z", "M8 11h4", "M8 15h8"],
  globe: [
    "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z",
    "M3 12h18",
    "M12 3c3 3 3 15 0 18c-3-3-3-15 0-18z"
  ],
  file: ["M7 3h7l4 4v14H7z", "M14 3v4h4"]
}

// <PHONE_3> -> "PHONE"
const typeOf = (placeholder: string) =>
  placeholder.match(/^<([A-Z0-9]+?)_\d+>$/)?.[1] ?? ""

const TYPE_ICONS: Record<string, string[]> = {
  EMAIL: ICONS.mail,
  PHONE: ICONS.phone,
  CC: ICONS.card,
  PASSWORD: ICONS.lock,
  TOKEN: ICONS.lock,
  SSN: ICONS.id,
  PASSPORT: ICONS.id,
  IPV4: ICONS.globe,
  PERSON: ICONS.id,
  ADDRESS: ICONS.globe
}
const iconFor = (type: string) => TYPE_ICONS[type] ?? ICONS.file

// Group titles, by placeholder type.
const TYPE_LABELS: Record<string, string> = {
  PHONE: "Phone numbers",
  EMAIL: "Emails",
  CC: "Card numbers",
  PASSWORD: "Passwords",
  TOKEN: "Tokens",
  SSN: "SSNs",
  IPV4: "IP addresses",
  PASSPORT: "Passports",
  CUSTOM: "Custom rules",
  PERSON: "Names",
  ADDRESS: "Addresses",
  ORGANIZATION: "Organisations"
}
const labelFor = (type: string) => TYPE_LABELS[type] ?? "Other values"
const CHEVRON = ["M9 6l6 6-6 6"]

// Masked value: phone and card numbers keep their last 4 digits, the rest is dots.
const DOT = "•"
const mask = (type: string, value: string) => {
  const digits = value.replace(/\D/g, "")
  if ((type === "PHONE" || type === "CC") && digits.length >= 7)
    return `${DOT.repeat(3)} ${DOT.repeat(3)} ${digits.slice(-4)}`
  return DOT.repeat(6)
}

// ─── Panel parts ─────────────────────────────────────────────────────────────

const getParts = () => {
  const panel = document.getElementById(LIST_ID)
  return {
    panel,
    toggle: document.querySelector(TOGGLE_SELECTOR) as HTMLButtonElement | null,
    title: panel?.querySelector(".vamisec-map-title") as HTMLElement | null,
    list: panel?.querySelector(".vamisec-map-list") as HTMLElement | null,
    count: panel?.querySelector(".vamisec-map-count") as HTMLElement | null,
    reveal: panel?.querySelector(".vamisec-map-reveal") as HTMLButtonElement | null
  }
}

// `byUser` remembers a manual close, so a later Redact does not reopen the panel.
const setOpen = (open: boolean, byUser: boolean) => {
  const { panel, toggle } = getParts()
  if (!panel) return
  panel.classList.toggle("open", open)
  toggle?.setAttribute("aria-expanded", String(open))
  if (byUser) {
    if (open) panel.removeAttribute("data-user-collapsed")
    else panel.setAttribute("data-user-collapsed", "true")
  }
}

const renderReveal = () => {
  const { reveal } = getParts()
  if (!reveal) return
  reveal.replaceChildren(
    icon(ui.mappingsRevealed ? ICONS.eyeOff : ICONS.eye),
    el("span", "", ui.mappingsRevealed ? "Hide values" : "Show values")
  )
  reveal.setAttribute("aria-pressed", String(ui.mappingsRevealed))
}

// One row: placeholder, value, Restore (the type icon is on the group header).
const buildRow = (placeholder: string) => {
  const type = typeOf(placeholder)
  const original = mappingByPlaceholder.get(placeholder) ?? ""

  const row = el("li", "vamisec-map-row")
  const ph = el("span", "vamisec-map-ph", placeholder)
  // Human in the loop: Layer 3 hid this value without being sure.
  if (reviewPlaceholders.has(placeholder)) {
    ph.append(el("span", "vamisec-map-check", "Check"))
    row.title = "Not sure this is sensitive. Restore it if it is not."
  }
  const value = el(
    "span",
    "vamisec-map-value",
    ui.mappingsRevealed ? original : mask(type, original)
  )
  value.classList.toggle("masked", !ui.mappingsRevealed)

  const restore = el("button", "vamisec-map-restore")
  restore.type = "button"
  restore.title = "Put the original value back in the prompt"
  restore.setAttribute(
    "aria-label",
    `Restore the original value of ${placeholder} in the prompt`
  )
  restore.append(icon(ICONS.undo), el("span", "", "Restore"))
  restore.addEventListener("click", (e) => {
    e.stopPropagation()
    restoreSinglePlaceholder(placeholder)
    // Keep keyboard users inside the panel after the row disappears.
    const { panel } = getParts()
    const next = panel?.querySelector(
      ".vamisec-map-sublist:not([hidden]) .vamisec-map-restore, .vamisec-map-group-head, .vamisec-map-close"
    ) as HTMLElement | null
    next?.focus()
  })

  row.append(ph, value, restore)
  return row
}

// One group per type: a header button (icon, name, count, chevron) that shows
// or hides the rows of that type. Open unless the user collapsed it.
const buildGroup = (type: string, placeholders: string[]) => {
  const open = !ui.mappingsClosedGroups.has(type)
  const group = el("li", "vamisec-map-group")

  const head = el("button", "vamisec-map-group-head")
  head.type = "button"
  head.setAttribute("aria-expanded", String(open))
  const kind = el("span", "vamisec-map-kind")
  kind.append(icon(iconFor(type)))
  const chevron = el("span", "vamisec-map-chevron")
  chevron.append(icon(CHEVRON))
  head.append(
    kind,
    el("span", "vamisec-map-group-label", labelFor(type)),
    el("span", "vamisec-map-group-count", String(placeholders.length)),
    chevron
  )

  const rows = el("ul", "vamisec-map-sublist")
  rows.hidden = !open
  rows.append(...placeholders.map(buildRow))

  head.addEventListener("click", () => {
    const nowOpen = ui.mappingsClosedGroups.has(type)
    if (nowOpen) ui.mappingsClosedGroups.delete(type)
    else ui.mappingsClosedGroups.add(type)
    head.setAttribute("aria-expanded", String(nowOpen))
    rows.hidden = !nowOpen
  })

  group.append(head, rows)
  return group
}

// Draws the list: groups in order of first appearance, or the empty hint.
const renderList = (list: HTMLElement, placeholders: string[]) => {
  if (placeholders.length === 0) {
    list.replaceChildren(
      el(
        "li",
        "vamisec-map-empty",
        "Nothing redacted yet. Use Redact under the prompt to hide sensitive values."
      )
    )
    return
  }
  const byType = new Map<string, string[]>()
  for (const ph of placeholders) {
    const type = typeOf(ph)
    byType.set(type, [...(byType.get(type) ?? []), ph])
  }
  list.replaceChildren(
    ...Array.from(byType, ([type, phs]) => buildGroup(type, phs))
  )
}

// ─── Public API ──────────────────────────────────────────────────────────────

// New values were added: the tab pops and glows once, and a small bubble says
// so for a few seconds. The panel itself stays closed until the user opens it.
const NOTICE_MS = 2000
const notifyAdded = (toggle: HTMLElement, added: number) => {
  const bubble = toggle.querySelector(".vamisec-toggle-notice")
  if (bubble)
    bubble.textContent = `${added} ${added === 1 ? "value" : "values"} saved in Mappings`
  // Restart the animation even if the previous one is still running.
  toggle.classList.remove("notice")
  void toggle.offsetWidth
  toggle.classList.add("notice")
  if (ui.mappingsNoticeTimer) window.clearTimeout(ui.mappingsNoticeTimer)
  ui.mappingsNoticeTimer = window.setTimeout(() => {
    toggle.classList.remove("notice")
    ui.mappingsNoticeTimer = null
  }, NOTICE_MS)
}

// Re-draws the rows for the given placeholders. Closes the panel when it is
// empty; never opens it by itself (the tab shows a notice instead).
export const updateRedactionList = (placeholders: string[]) => {
  const { panel, toggle, title, list, count, reveal } = getParts()
  if (!panel || !title || !list) return

  const unique = Array.from(new Set(placeholders))
  const n = unique.length
  const before = Number(toggle?.dataset.count ?? 0)
  title.textContent = `Mappings (${n})`
  if (count) count.textContent = `${n} ${n === 1 ? "mapping" : "mappings"}`
  if (toggle) {
    toggle.dataset.count = String(n)
    const badge = toggle.querySelector(".vamisec-toggle-count")
    if (badge) badge.textContent = String(n)
    toggle.setAttribute("aria-label", `Show mappings (${n})`)
  }

  renderList(list, unique)
  if (reveal) reveal.hidden = n === 0 // nothing to show or hide

  if (toggle && n > before && !panel.classList.contains("open")) notifyAdded(toggle, n - before)
  if (n === 0) {
    setOpen(false, false)
    panel.removeAttribute("data-user-collapsed")
  }
}

// Builds the (initially closed) panel and its square button, once per page.
export const ensureControls = () => {
  if (document.getElementById(LIST_ID)) return

  const panel = el("section", "")
  panel.id = LIST_ID
  panel.setAttribute("aria-label", "Mappings")
  panel.setAttribute("data-vamisec-themed", "")
  panel.setAttribute("data-theme", "dark") // until ui/theme.ts reads the setting

  const header = el("div", "vamisec-map-header")
  const close = el("button", "vamisec-map-close")
  close.type = "button"
  close.setAttribute("aria-label", "Close mappings")
  close.title = "Close (values stay redacted)"
  close.append(icon(ICONS.close))
  header.append(el("h2", "vamisec-map-title", "Mappings (0)"), close)

  const list = el("ul", "vamisec-map-list")

  const footer = el("div", "vamisec-map-footer")
  const reveal = el("button", "vamisec-map-reveal")
  reveal.type = "button"
  reveal.addEventListener("click", () => {
    ui.mappingsRevealed = !ui.mappingsRevealed
    renderReveal()
    // Re-draw the same placeholders (open groups stay open), now masked or shown.
    const shown = Array.from(
      list.querySelectorAll(".vamisec-map-ph"),
      (n) => n.textContent ?? ""
    )
    renderList(list, shown)
  })
  footer.append(reveal, el("span", "vamisec-map-count", "0 mappings"))

  panel.append(header, list, footer)

  // Closed state: square logo button + count badge + "Mappings".
  const toggle = el("button", "vamisec-panel-toggle")
  toggle.type = "button"
  toggle.dataset.count = "0"
  toggle.setAttribute("aria-controls", LIST_ID)
  toggle.setAttribute("aria-expanded", "false")
  toggle.setAttribute("aria-label", "Show mappings (0)")
  toggle.setAttribute("data-vamisec-themed", "")
  toggle.setAttribute("data-theme", "dark")
  const tile = el("span", "vamisec-toggle-tile")
  // Logo and label share one tab, so they stay aligned whatever the label width.
  tile.append(
    buildLogo(),
    el("span", "vamisec-toggle-label", "Mappings"),
    el("span", "vamisec-toggle-count", "0")
  )
  // "4 values saved in Mappings", shown for a few seconds after a Redact.
  const notice = el("span", "vamisec-toggle-notice")
  notice.setAttribute("role", "status")
  notice.setAttribute("aria-live", "polite")
  toggle.append(notice, tile)

  toggle.addEventListener("click", () => {
    toggle.classList.remove("notice")
    setOpen(true, true)
    close.focus()
  })
  close.addEventListener("click", (e) => {
    setOpen(false, true)
    // Give focus back to the tab only for keyboard users (detail 0 = Enter or
    // Space); after a mouse click it would just leave a focus ring behind.
    if (e.detail === 0) toggle.focus()
  })
  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return
    e.stopPropagation()
    setOpen(false, true)
    toggle.focus()
  })

  document.documentElement.appendChild(panel)
  document.documentElement.appendChild(toggle) // right after the panel: styles.ts relies on it
  renderReveal()
  updateRedactionList([]) // start with the empty hint
  startThemeSync()
}

// Shows/hides the panel and its button together
// (used when the user flips the master switch).
export const setUiVisible = (visible: boolean) => {
  const { panel, toggle } = getParts()
  // "" (not "block") so the stylesheet keeps control of the layout and of
  // hiding the button while the panel is open.
  if (panel) panel.style.display = visible ? "" : "none"
  if (toggle) toggle.style.display = visible ? "" : "none"
}
