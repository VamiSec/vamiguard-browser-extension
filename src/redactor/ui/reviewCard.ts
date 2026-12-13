// ROLE: the "Is this sensitive?" card - the human in the loop.
//
// Layer 3 hides a value even when it is not sure (e.g. 12 rue de la Paix,
// ADDRESS 0.45 vs PERSON 0.40), and lists its placeholder in
// `reviewPlaceholders`. This small card, right above the prompt box, asks the
// user about each one, one at a time:
//
//   Keep hidden  -> the value stays hidden, it is no longer "to check"
//   Show it      -> the real value goes back in the prompt (single Restore)
//
// It opens by itself after Redact, closes with its x button, and reopens from
// the footer's "N to check" chip.
//
// Same card, second question: after switching to Regex only, the values
// Enhanced mode hid (names, addresses...) stay hidden. The card says so and
// offers to show them (Show them) or to keep them hidden. Built with createElement (never innerHTML),
// styled in ui/styles.ts (.vamisec-review-card).

import { mappingByPlaceholder, notSensitive, reviewPlaceholders, ui } from "../state"
import { restoreSinglePlaceholder } from "./mappingsPanel"

const SVG_NS = "http://www.w3.org/2000/svg"
const GAP_ABOVE_CARD = 8 // px between our card and the prompt box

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

// Thin "?" in a circle.
const helpIcon = () => {
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("fill", "none")
  svg.setAttribute("stroke", "currentColor")
  svg.setAttribute("stroke-width", "2")
  svg.setAttribute("stroke-linecap", "round")
  svg.setAttribute("aria-hidden", "true")
  for (const d of [
    "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z",
    "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6",
    "M12 17h.01"
  ]) {
    const p = document.createElementNS(SVG_NS, "path")
    p.setAttribute("d", d)
    svg.appendChild(p)
  }
  return svg
}

const button = (className: string, label: string, onClick: () => void) => {
  const b = el("button", className, label)
  b.type = "button" // never submit the host's form
  b.addEventListener("click", (e) => {
    e.preventDefault()
    e.stopPropagation()
    onClick()
  })
  return b
}

// The card, created on first use.
const ensureCard = () => {
  if (ui.reviewCard && document.body.contains(ui.reviewCard)) return ui.reviewCard
  const card = el("div", "vamisec-review-card")
  card.setAttribute("role", "region")
  card.setAttribute("aria-label", "VamiGuard: is this sensitive?")
  card.hidden = true
  document.body.appendChild(card)
  ui.reviewCard = card
  return card
}

// Fills the card and shows it. `key` says what it shows: the same key means
// the card is already up to date, so it is left alone (keeps focus and hover).
const showCard = (
  key: string,
  parts: {
    title: string
    count?: string
    text: (string | Node)[]
    keep: { label: string; run: () => void }
    show: { label: string; run: () => void }
    close: () => void
  }
) => {
  const card = ensureCard()
  if (!card.hidden && card.dataset.key === key) return
  card.dataset.key = key

  const head = el("div", "vamisec-review-head")
  const icon = el("span", "vamisec-review-icon")
  icon.append(helpIcon())
  head.append(icon, el("span", "vamisec-review-title", parts.title))
  if (parts.count) head.append(el("span", "vamisec-review-count", parts.count))
  const close = button("vamisec-review-close", "×", () => {
    parts.close()
    card.hidden = true
  })
  close.setAttribute("aria-label", "Close, decide later")
  close.title = "Decide later"
  head.append(close)

  const text = el("p", "vamisec-review-text")
  text.append(...parts.text)

  const actions = el("div", "vamisec-review-actions")
  actions.append(
    button("vamisec-review-keep", parts.keep.label, parts.keep.run),
    button("vamisec-review-show", parts.show.label, parts.show.run)
  )

  card.replaceChildren(head, text, actions)
  card.hidden = false
}

const hideCard = () => {
  if (ui.reviewCard) ui.reviewCard.hidden = true
}

const valueMark = (placeholder: string) =>
  el("mark", "vamisec-review-value", mappingByPlaceholder.get(placeholder) ?? placeholder)

// What the card can ask about, from the placeholders still in the prompt:
//   toCheck      Enhanced: values Layer 3 hid without being sure
//   enhancedOff  Regex only: values hidden earlier by Enhanced (names,
//                addresses, organisations) that Regex only would not hide
export interface ReviewState {
  toCheck: string[]
  enhancedOff: string[]
}

// Shows the right question, or hides the card. `changed` is called after a
// button, so the footer and badges update.
export const renderReviewCard = (state: ReviewState, changed: () => void) => {
  ui.reviewChanged = changed

  // Switched to Regex only while Enhanced values are still hidden.
  if (state.enhancedOff.length > 0 && !ui.modeNoticeClosed) {
    const n = state.enhancedOff.length
    const shown = state.enhancedOff.slice(0, 3)
    const text: (string | Node)[] = [
      n === 1 ? "This value was hidden by Enhanced mode: " : `These ${n} values were hidden by Enhanced mode: `
    ]
    shown.forEach((ph, i) => text.push(...(i ? [", "] : []), valueMark(ph)))
    if (n > shown.length) text.push(` and ${n - shown.length} more`)
    text.push(". Regex only would not hide them.")
    showCard(`mode:${state.enhancedOff.join(",")}`, {
      title: "Enhanced privacy is off",
      text,
      keep: {
        label: "Keep hidden",
        run: () => {
          ui.modeNoticeClosed = true
          hideCard()
          ui.reviewChanged()
        }
      },
      show: {
        label: n === 1 ? "Show it" : "Show them",
        run: () => {
          state.enhancedOff.forEach((ph) => restoreSinglePlaceholder(ph))
          ui.reviewChanged()
        }
      },
      close: () => {
        ui.modeNoticeClosed = true
      }
    })
    return
  }

  if (!ui.reviewCardOpen || state.toCheck.length === 0) {
    hideCard()
    if (state.toCheck.length === 0) ui.reviewCardOpen = false
    return
  }

  // Enhanced: one value at a time.
  const placeholder = state.toCheck[0]
  showCard(`check:${placeholder}:${state.toCheck.length}`, {
    title: "Is this sensitive?",
    count: state.toCheck.length > 1 ? `1 of ${state.toCheck.length}` : undefined,
    text: ["We hid ", valueMark(placeholder), " but we're not sure it's sensitive."],
    keep: {
      label: "Keep hidden",
      run: () => {
        reviewPlaceholders.delete(placeholder)
        ui.reviewChanged()
      }
    },
    show: {
      label: "Show it",
      run: () => {
        // Not sensitive: Layer 3 will not count, hide or ask about it again.
        const value = mappingByPlaceholder.get(placeholder)
        if (value) notSensitive.add(value)
        restoreSinglePlaceholder(placeholder) // also takes it off the review list
        ui.reviewChanged()
      }
    },
    close: () => {
      ui.reviewCardOpen = false
    }
  })
}

// Opens the card (after Redact, or from the footer's "N to check" chip).
export const openReviewCard = () => {
  ui.reviewCardOpen = true
  ui.modeNoticeClosed = false
  ui.reviewChanged()
}

// Keeps the card right above the prompt box, aligned on its right edge.
// Called on every animation frame by the monitor.
export const placeReviewCard = (rect: DOMRect) => {
  const card = ui.reviewCard
  if (!card || card.hidden) return
  const theme = ui.monitorFooter?.root.getAttribute("data-theme")
  if (theme && card.getAttribute("data-theme") !== theme)
    card.setAttribute("data-theme", theme)
  const width = card.offsetWidth
  const height = card.offsetHeight
  card.style.left = `${Math.max(rect.left, rect.right - width)}px`
  card.style.top = `${Math.max(GAP_ABOVE_CARD, rect.top - height - GAP_ABOVE_CARD)}px`
}

// Removes the card (when we stop watching the prompt box).
export const removeReviewCard = () => {
  ui.reviewCard?.remove()
  ui.reviewCard = null
  ui.reviewCardOpen = false
}
