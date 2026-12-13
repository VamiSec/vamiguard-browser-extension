// ROLE: build and update the compact VamiGuard FOOTER shown under the prompt box.
//
// It holds the logo + two-colour name, one status line (thin icon + text) and
// ONE action button. It contains NO detection logic: the monitor tells it how
// many values are redacted / remaining and it only draws.
//
// What it shows, by state:
//
//   state      status icon + text              button
//   ---------  ------------------------------  -------------------
//   empty      green dot   "Active"            "Redact"  (muted)
//   clean      green dot   "Active"            "Redact"  (muted)
//   detected   amber ring  "3 sensitive items" "Redact"
//   + an orange "1 to check" chip when Layer 3 hid a value without being sure;
//     clicking it opens the "Is this sensitive?" card (ui/reviewCard.ts).
//   partial    amber ring  "1 redacted - 2 remaining"   "Redact"
//   redacted   green check "3 items redacted"  "Restore"
//
// Left of the button, in every state: the "Real values" switch (off by default).
//
// Built with createElement/createElementNS (never innerHTML) so strict page
// policies (Trusted Types) cannot block it. All styling lives in ui/styles.ts.

import { BADGE_CONTAINER_ID, REDACT_BTN_ID } from "../config"
import { ui } from "../state"

// ─── What the footer can show ────────────────────────────────────────────────

export interface FooterState {
  hasText: boolean // is there any text in the prompt box?
  redacted: number // placeholders already in the text (<EMAIL_1>, ...)
  remaining: number // sensitive values still readable in the text
  toCheck: number // values Layer 3 is not sure about (human in the loop)
  // Long text in Enhanced: the live scan skipped the model, so "nothing
  // found" isn't final and Redact must stay clickable to run it.
  namesUnchecked?: boolean
}

// The five situations the footer can be in:
//   empty / clean = nothing to protect ("Active");  detected = raw values only;
//   partial = raw values AND placeholders;           redacted = placeholders only.
export type FooterKind = "empty" | "clean" | "detected" | "partial" | "redacted"

export const footerKind = (s: FooterState): FooterKind => {
  if (!s.hasText) return "empty"
  if (s.remaining > 0) return s.redacted > 0 ? "partial" : "detected"
  return s.redacted > 0 ? "redacted" : "clean"
}

export interface FooterHandlers {
  onRedact: (event: Event) => void
  onRestore: (event: Event) => void
  onToggleReveal: (on: boolean) => void // the "Real values" switch
  onOpenReview: () => void // the "N to check" chip
  onOpenModelMenu: () => void // the model chip: choose the Layer 2 model
}

export interface FooterParts {
  root: HTMLDivElement
  text: HTMLSpanElement // the status text (this is what ui.monitorBadge points at)
  icon: HTMLSpanElement // holds the dot / ring / check
  action: HTMLButtonElement // the single button: Redact, or Restore once all is redacted
  actionIcon: HTMLSpanElement
  actionLabel: HTMLSpanElement
  reveal: HTMLButtonElement // the "Real values" switch
  check: HTMLButtonElement // orange "N to check" chip (human in the loop)
  model: HTMLButtonElement // Layer 2's model and its state; click = choose (ui/modelStatus.ts)
}

// ─── Small DOM helpers ───────────────────────────────────────────────────────

const SVG_NS = "http://www.w3.org/2000/svg"

const svgEl = (tag: string, attrs: Record<string, string>) => {
  const node = document.createElementNS(SVG_NS, tag)
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v))
  return node
}

const span = (className: string, text?: string) => {
  const node = document.createElement("span")
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

// ─── Logo and status icons ───────────────────────────────────────────────────

// The VamiGuard hexagon (same shape as the popup logo). Left half teal, right
// half follows the footer's teal so it stays readable on light and dark pages.
const MARK_PATH =
  "M96 16 L30 58 Q16 66 16 82 L16 156 Q16 174 30 184 L122 246 L122 198 L46 100 L96 136 Z"

export const buildLogo = () => {
  const svg = svgEl("svg", {
    viewBox: "32 32 224 230",
    "aria-hidden": "true",
    focusable: "false"
  })
  const g = svgEl("g", { transform: "translate(16 16)" })
  const left = svgEl("path", { d: MARK_PATH })
  left.style.fill = "#00949d"
  const right = svgEl("path", {
    d: MARK_PATH,
    transform: "translate(256 0) scale(-1 1)"
  })
  right.style.fill = "var(--vg-teal)"
  const bar = svgEl("rect", { x: "112", y: "96", width: "32", height: "22" })
  bar.style.fill = "var(--vg-teal)"
  g.append(left, right, bar)
  svg.append(g)
  return svg
}

type IconKind = "dot" | "warn" | "ok"

const buildIcon = (kind: IconKind): Element => {
  // The green "Active" dot is drawn as SVG too (a 6px circle in a 12px box), so
  // every status icon has the same size and colour rules (.vamisec-status-icon).
  const svg = svgEl("svg", {
    viewBox: "0 0 12 12",
    class: `vamisec-status-icon ${kind === "dot" ? "ok" : kind}`,
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false"
  })
  if (kind === "dot") {
    svg.append(svgEl("circle", { cx: "6", cy: "6", r: "3", fill: "currentColor", stroke: "none" }))
  } else if (kind === "warn") {
    // thin alert circle with a short "!" inside
    svg.append(
      svgEl("circle", { cx: "6", cy: "6", r: "5", "stroke-width": "1.1" }),
      svgEl("path", { d: "M6 3.4v3.2M6 8.5v.01", "stroke-width": "1.2" })
    )
  } else {
    // slender check, no circle around it
    svg.append(svgEl("path", { d: "M2.2 6.4l2.4 2.4 5-5.6", "stroke-width": "1.3" }))
  }
  return svg
}

// Icons of the single action button (outline, 24px grid, drawn with currentColor).
type ActionKind = "redact" | "restore"

const buildActionIcon = (kind: ActionKind): Element => {
  const svg = svgEl("svg", {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false"
  })
  if (kind === "redact") {
    // shield with a small padlock keyhole
    svg.append(
      svgEl("path", {
        d: "M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3"
      }),
      svgEl("circle", { cx: "12", cy: "11", r: "1" }),
      svgEl("path", { d: "M12 12v2.5" })
    )
  } else {
    // undo arrow
    svg.append(
      svgEl("path", { d: "M9 14l-4 -4l4 -4" }),
      svgEl("path", { d: "M5 10h11a4 4 0 1 1 0 8h-1" })
    )
  }
  return svg
}

// ─── Public API ──────────────────────────────────────────────────────────────

// Builds the footer once. The button is type="button" on purpose: the footer sits
// next to the host's <form>, and a default submit button would send the message.
export const createFooter = (handlers: FooterHandlers): FooterParts => {
  const root = document.createElement("div")
  root.id = BADGE_CONTAINER_ID
  root.className = "vamisec-badge-container idle"
  root.setAttribute("role", "group")
  root.setAttribute("aria-label", "VamiGuard")

  // Logo + name. "Vami" and "Guard" live inside ONE wordmark element: the brand
  // container spaces its direct children apart (logo | name), so keeping the two
  // halves as separate children would split the name into "Vami Guard".
  const wordmark = span("vamisec-wordmark")
  wordmark.append(
    span("vamisec-vami", "Vami"),
    span("vamisec-guard", "Guard"),
    span("vamisec-ready", "is ready") // replaces the old corner "VamiGuard ready" pill
  )
  const brand = span("vamisec-brand")
  brand.append(buildLogo(), wordmark)

  const status = span("vamisec-badge")
  status.setAttribute("role", "status")
  status.setAttribute("aria-live", "polite")
  const icon = span("vamisec-status-slot")
  const text = span("vamisec-badge-text", "Active")
  status.append(icon, text)

  // Layer 2's model and its state, drawn by ui/modelStatus.ts (Enhanced mode
  // only). Click: a small menu to choose the model.
  const model = document.createElement("button")
  model.type = "button"
  model.className = "vamisec-model-chip"
  model.hidden = true
  model.setAttribute("aria-haspopup", "menu")
  model.addEventListener("click", (e) => {
    e.preventDefault()
    handlers.onOpenModelMenu()
  })

  // Orange "N to check" chip, next to the status (which ignores the mouse).
  const check = document.createElement("button")
  check.type = "button"
  check.className = "vamisec-check-chip"
  check.hidden = true
  check.title = "Values we hid without being sure. Click to check them."
  check.addEventListener("click", (e) => {
    e.preventDefault()
    handlers.onOpenReview()
  })

  // One button with an icon and a word. Its role (data-action) follows the state:
  // "redact" while values remain, "restore" once everything is redacted.
  const action = document.createElement("button")
  action.type = "button"
  action.className = "vamisec-action-btn"
  action.id = REDACT_BTN_ID
  action.dataset.action = "redact"
  const actionIcon = span("vamisec-btn-icon")
  const actionLabel = span("vamisec-btn-label", "Redact")
  actionIcon.append(buildActionIcon("redact"))
  action.append(actionIcon, actionLabel)
  action.addEventListener("click", (event) =>
    action.dataset.action === "restore"
      ? handlers.onRestore(event)
      : handlers.onRedact(event)
  )

  // "Real values" switch: shows the real values in the conversation, on this
  // screen only (assistant/revealInChat.ts). Off by default.
  const reveal = document.createElement("button")
  reveal.type = "button"
  reveal.className = "vamisec-reveal"
  reveal.setAttribute("role", "switch")
  reveal.setAttribute("aria-checked", String(ui.chatRevealed))
  reveal.title = "Show the real values in this conversation (on your screen only)"
  const track = span("vamisec-switch")
  track.append(span("vamisec-switch-knob"))
  reveal.append(track, span("vamisec-reveal-label", "Real values"))
  reveal.addEventListener("click", () => {
    const on = reveal.getAttribute("aria-checked") !== "true"
    reveal.setAttribute("aria-checked", String(on))
    handlers.onToggleReveal(on)
  })

  const actions = span("vamisec-actions")
  actions.append(reveal, action)

  root.append(brand, span("vamisec-sep"), status, check, model, actions)
  return { root, text, icon, action, actionIcon, actionLabel, reveal, check, model }
}

// What each state looks like. The single button is muted when there is nothing
// to do, "Redact" while values remain, and "Restore" once everything is redacted.
const present = (kind: FooterKind, s: FooterState) => {
  switch (kind) {
    case "detected":
      return {
        icon: "warn" as IconKind,
        alert: true,
        label: `${s.remaining} sensitive ${plural(s.remaining, "item", "items")}`,
        action: "redact" as ActionKind,
        enabled: true
      }
    case "partial":
      return {
        icon: "warn" as IconKind,
        alert: true,
        label: `${s.redacted} redacted - ${s.remaining} remaining`,
        action: "redact" as ActionKind,
        enabled: true
      }
    case "redacted":
      return {
        icon: "ok" as IconKind,
        alert: false,
        label: `${s.redacted} ${plural(s.redacted, "item", "items")} redacted`,
        action: "restore" as ActionKind,
        enabled: true
      }
    default:
      return {
        icon: "dot" as IconKind,
        alert: false,
        label: "Active",
        action: "redact" as ActionKind,
        enabled: false
      }
  }
}

// Updates icon, text, classes and button states. Safe to call on every scan.
export const renderFooter = (parts: FooterParts, state: FooterState) => {
  const view = present(footerKind(state), state)

  parts.root.classList.toggle("alert", view.alert)
  parts.root.classList.toggle("idle", !view.alert)
  // status.ts looks for "alert" on the text element to protect this message.
  parts.text.classList.toggle("alert", view.alert)

  parts.text.textContent = view.label
  parts.icon.replaceChildren(buildIcon(view.icon))

  // Only touch the button when its role changes, so a hover or focus is not lost.
  if (parts.action.dataset.action !== view.action) {
    parts.action.dataset.action = view.action
    parts.actionLabel.textContent = view.action === "restore" ? "Restore" : "Redact"
    parts.actionIcon.replaceChildren(buildActionIcon(view.action))
  }
  parts.action.disabled = !view.enabled && !(state.namesUnchecked && state.hasText)

  parts.check.hidden = state.toCheck === 0
  parts.check.textContent = `${state.toCheck} to check`
}

// ─── Light / dark ────────────────────────────────────────────────────────────

// Reads the first non-transparent background around `host` and picks the
// matching footer palette (the page may be light or dark, whatever the OS says).
// NOTE: nothing calls this yet, so the footer keeps its dark palette. Call
// applyFooterTheme from monitor.ts to switch it on (styles.ts already has both).
export const footerTheme = (host: HTMLElement): "light" | "dark" => {
  let el: HTMLElement | null = host
  while (el) {
    const m = getComputedStyle(el).backgroundColor.match(
      /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/
    )
    if (m && (m[4] === undefined || parseFloat(m[4]) > 0.5)) {
      const [r, g, b] = [m[1], m[2], m[3]].map(Number)
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5 ? "light" : "dark"
    }
    el = el.parentElement
  }
  return "dark"
}

// Sets data-theme="light" | "dark" on the footer (ui/styles.ts reads it).
export const applyFooterTheme = (parts: FooterParts, host: HTMLElement) => {
  const theme = footerTheme(host)
  if (parts.root.getAttribute("data-theme") !== theme)
    parts.root.setAttribute("data-theme", theme)
}
