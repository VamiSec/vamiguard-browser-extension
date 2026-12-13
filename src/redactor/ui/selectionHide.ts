// ROLE: select text in the prompt box -> a small bubble offers to hide it.
//
//   Select a word        -> "Hide":    it becomes <CUSTOM_n> right away (and
//                           every other place it appears in the prompt), and
//                           an exact-text custom rule is saved, so it is hidden
//                           from now on too (and listed in the popup).
//   Select a placeholder -> "Restore": the real value goes back for THAT ONE
//                           placeholder; the others stay hidden.
//
// Values already detected (underlined in blue / orange):
//   Select the WHOLE value -> "Hide": hidden now with its own type (<EMAIL_n>,
//                           <IBAN_n>...), no rule added. A double-click on
//                           the underline selects the whole value at once.
//   Select only PART of it (or more than it) -> no bubble: hiding a piece by
//                           hand would cut it in two (<CUSTOM_1>acme.com).
//
// Only for the user's OWN values (hidden by hand, or an exact-text custom
// rule), the bubble also offers "Remove rule", grey, after a bar:
//   Select such a word   -> "Hide" | "Remove rule": Remove rule means it is no
//                           longer hidden from now on (the custom rule is
//                           deleted, also in the popup).
//   Select its <CUSTOM_n> -> "Restore" + "Remove rule": the value goes back
//                           everywhere in the prompt and <CUSTOM_n> is freed, so
//                           the next value hidden takes that number again.
//
// The bubble sits just below the selection (sites put their own format
// toolbar above it), and only for a word or a short name (up to 4 words).
// Built with createElement (never innerHTML), styled in ui/styles.ts
// (.vamisec-select-bubble).

import { PLACEHOLDER_REGEX, type PlaceholderType } from "../config"
import {
  forgetRule,
  hideByHand,
  hideFound,
  isCustomValue,
  restoreOne
} from "../layers/decision/manual"
import { getPromptText } from "../prompt/readPrompt"
import { setPromptText } from "../prompt/writePrompt"
import { getCustomRules, newRuleId } from "../../shared/rules"
import { settingsStore } from "../../shared/storage"
import { handHidden, mappingByPlaceholder, prefs, ui } from "../state"
import { buildLogo } from "./footer"
import { restoreSinglePlaceholder, updateRedactionList } from "./mappingsPanel"
import { updateStatus } from "./status"

// Only a word or a short name: a sentence is not "a value to hide".
const MIN_LENGTH = 2 // a single letter is too easy to hide by mistake
const MAX_LENGTH = 60
const MAX_WORDS = 4
const GAP = 8 // px between the bubble and the selection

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

// "custom": a word hidden by the user's own rule (Remove rule).
// "restore" with `custom`: that word's <CUSTOM_n> (Restore + Remove rule).
type Choice =
  | { kind: "hide"; promptEl: HTMLElement; range: Range; value: string }
  | { kind: "custom"; promptEl: HTMLElement; range: Range; value: string }
  | { kind: "detected"; promptEl: HTMLElement; range: Range; value: string; type: PlaceholderType }
  | {
      kind: "restore"
      promptEl: HTMLElement
      range: Range
      placeholder: string
      nth: number
      custom: string | null // the value, when its rule can be removed
    }

// Rebuilds the bubble only when what it offers changes.
const bubbleKey = (c: Choice) => (c.kind === "restore" && c.custom ? "restore-custom" : c.kind)

// How many times `placeholder` appears in the prompt before `offset` of
// `node`: which occurrence the user selected (0 = the first).
const occurrenceIndex = (promptEl: HTMLElement, node: Text, offset: number, placeholder: string) => {
  let count = 0
  const walker = document.createTreeWalker(promptEl, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const data = (n as Text).data
    const end = n === node ? offset : data.length
    for (let i = data.indexOf(placeholder); i !== -1 && i < end; i = data.indexOf(placeholder, i + 1))
      count += 1
    if (n === node) break
  }
  return count
}

// The one placeholder the selection is on (e.g. the user selected <CUSTOM_1>
// or part of it), and which occurrence it is, or null.
const selectedPlaceholder = (promptEl: HTMLElement, range: Range, selected: string) => {
  const node = range.startContainer
  if (node !== range.endContainer || !(node instanceof Text)) return null
  const hits = Array.from(node.data.matchAll(new RegExp(PLACEHOLDER_REGEX.source, "g")))
    .map((m) => ({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }))
    .filter((p) => range.startOffset < p.end && p.start < range.endOffset)
  if (hits.length !== 1) return null
  // Not much more than the placeholder itself (a space around it is fine).
  if (selected.length > hits[0].text.length + 2) return null
  if (!mappingByPlaceholder.has(hits[0].text)) return null
  return {
    placeholder: hits[0].text,
    nth: occurrenceIndex(promptEl, node, hits[0].start, hits[0].text)
  }
}

// -1 if point a is before point b, 0 if equal, 1 if after.
const comparePoints = (aNode: Node, aOffset: number, bNode: Node, bOffset: number) => {
  const at = document.createRange()
  at.setStart(aNode, aOffset)
  at.collapse(true)
  return -at.comparePoint(bNode, bOffset)
}

// The detected values (underlined, ui.sensitiveRanges) the selection overlaps,
// even by one character. Touching one only at its edge does not count.
const detectedUnder = (sel: Range) =>
  ui.sensitiveRanges.filter(({ range: r }) => {
    if (!r.startContainer.isConnected || !r.endContainer.isConnected) return false
    try {
      return (
        comparePoints(sel.startContainer, sel.startOffset, r.endContainer, r.endOffset) < 0 &&
        comparePoints(r.startContainer, r.startOffset, sel.endContainer, sel.endOffset) < 0
      )
    } catch {
      return false // the editor replaced its text nodes since the last scan
    }
  })

// A detected value (an underline) -> what its bubble offers: the user's own
// word gets Hide | Remove rule, any other value gets Hide with its own type.
const choiceFor = (
  promptEl: HTMLElement,
  entry: (typeof ui.sensitiveRanges)[number],
  range: Range
): Choice => {
  const value = entry.value.trim()
  return entry.type === "CUSTOM" && isCustomValue(value)
    ? { kind: "custom", promptEl, range, value }
    : { kind: "detected", promptEl, range, value, type: entry.type as PlaceholderType }
}

// ─── Double-click an underline ──────────────────────────────────────────────
// A double-click normally selects one word. On an underlined value it selects
// the WHOLE value instead, even when it has spaces ("+33 6 12 34 56 78",
// "12 rue de la Paix"), so the bubble offers Hide for all of it.

const underlineAt = (x: number, y: number) =>
  ui.sensitiveRanges.find(({ range }) => {
    if (!range.startContainer.isConnected) return false
    return Array.from(range.getClientRects()).some(
      (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    )
  }) ?? null

const onDoubleClick = (e: MouseEvent) => {
  const promptEl = ui.monitoredPromptEl
  if (!promptEl || !prefs.redactorEnabled || !promptEl.contains(e.target as Node)) return
  const entry = underlineAt(e.clientX, e.clientY)
  const sel = window.getSelection()
  if (!entry || !sel) return
  sel.removeAllRanges()
  sel.addRange(entry.range.cloneRange()) // selectionchange -> the bubble
}

// What the bubble should offer for the selection, if anything.
const currentChoice = (): Choice | null => {
  const promptEl = ui.monitoredPromptEl
  const sel = window.getSelection()
  if (!promptEl || !prefs.redactorEnabled || !sel || sel.rangeCount === 0) return null
  if (sel.isCollapsed || promptEl instanceof HTMLTextAreaElement) return null
  const range = sel.getRangeAt(0)
  if (!promptEl.contains(range.commonAncestorContainer)) return null
  const value = sel.toString().trim()

  const hit = selectedPlaceholder(promptEl, range, value)
  if (hit) {
    const original = mappingByPlaceholder.get(hit.placeholder) ?? ""
    const custom =
      hit.placeholder.startsWith("<CUSTOM_") && isCustomValue(original) ? original : null
    return { kind: "restore", promptEl, range, ...hit, custom }
  }

  if (/[<>]/.test(value)) return null // touches a placeholder

  // Touches a detected (underlined) value? Selected WHOLE, it can be hidden
  // now with its own type, however long (an IBAN is 7 "words"). Only PART of
  // it, or more than it: no bubble, since "jean@" out of jean@acme.com would
  // give <CUSTOM_1>acme.com.
  const touched = detectedUnder(range)
  if (touched.length > 0) {
    return touched.length === 1 && touched[0].value.trim() === value
      ? choiceFor(promptEl, touched[0], range)
      : null
  }

  // Free text: only a word or a short name.
  if (value.length < MIN_LENGTH || value.length > MAX_LENGTH) return null
  if (/\n/.test(value) || value.split(/\s+/).length > MAX_WORDS) return null
  if (isCustomValue(value)) return { kind: "custom", promptEl, range, value }
  return { kind: "hide", promptEl, range, value }
}

// Swaps the value in the prompt, then refreshes Mappings, footer and badges.
const hide = (promptEl: HTMLElement, value: string) => {
  const text = getPromptText(promptEl)
  const { redacted, placeholder } = hideByHand(text, value)
  if (!placeholder || redacted === text) return
  setPromptText(promptEl, redacted)
  updateRedactionList(redacted.match(PLACEHOLDER_REGEX) || [])
  ui.reviewChanged() // re-scan: footer count, badges, underlines
  updateStatus(`Hidden as ${placeholder}`)
  saveRule(value.trim())
    .then(() => {
      if (!prefs.redactCustomPatternsEnabled)
        updateStatus("Rule saved, but Custom rules are off in the popup")
    })
    .catch(() => updateStatus("Hidden, but the rule could not be saved"))
}

// Hides now a value the layers already found, as <EMAIL_n>, <IBAN_n>... No
// rule is saved: its detector finds it anyway.
const hideDetected = (promptEl: HTMLElement, value: string, type: PlaceholderType) => {
  const text = getPromptText(promptEl)
  const { redacted, placeholder } = hideFound(text, value, type)
  if (!placeholder || redacted === text) return
  setPromptText(promptEl, redacted)
  updateRedactionList(redacted.match(PLACEHOLDER_REGEX) || [])
  ui.reviewChanged()
  updateStatus(`Hidden as ${placeholder}`)
}

// Saves an exact-text custom rule, unless the same one already exists.
const saveRule = async (value: string) => {
  const settings = await settingsStore.get()
  const rules = getCustomRules(settings)
  if (rules.some((r) => r.kind === "text" && r.pattern.trim() === value)) return
  await settingsStore.set({
    ...settings,
    customRules: [
      ...rules,
      { id: newRuleId(), name: value, kind: "text", pattern: value, enabled: true }
    ],
    customPatterns: [],
    customRegexPatterns: []
  })
}

// Deletes the exact-text custom rule(s) for `value` from the saved settings.
const deleteSavedRule = async (value: string) => {
  const settings = await settingsStore.get()
  const rules = getCustomRules(settings)
  const kept = rules.filter((r) => !(r.kind === "text" && r.pattern.trim() === value))
  if (kept.length === rules.length) return
  await settingsStore.set({
    ...settings,
    customRules: kept,
    customPatterns: [],
    customRegexPatterns: []
  })
}

// Stops hiding the user's own value from now on. With a placeholder, its value
// goes back everywhere in the prompt first, and the number is freed.
const removeRule = (value: string, placeholder?: string) => {
  const v = value.trim()
  if (placeholder) restoreSinglePlaceholder(placeholder)
  forgetRule(v)
  ui.reviewChanged() // re-scan: the underline and the footer count go
  updateStatus(`Rule removed: "${v}" is no longer hidden`)
  deleteSavedRule(v).catch(() => updateStatus("Rule removed here, but not saved"))
}

// Puts the real value back for the selected placeholder only. When it was the
// last one, it is the same as Restore in Mappings (the mapping is freed).
const restore = (promptEl: HTMLElement, placeholder: string, nth: number) => {
  const value = mappingByPlaceholder.get(placeholder)
  if (!value) return
  const text = getPromptText(promptEl)
  if (text.split(placeholder).length - 1 <= 1) {
    restoreSinglePlaceholder(placeholder)
    handHidden.delete(value)
  } else {
    const restored = restoreOne(text, placeholder, nth, value)
    if (restored === text) return
    setPromptText(promptEl, restored)
    updateRedactionList(restored.match(PLACEHOLDER_REGEX) || [])
    updateStatus(`Restored one ${placeholder}`)
  }
  ui.reviewChanged()
}

const hideBubble = () => {
  if (ui.selectBubble) ui.selectBubble.hidden = true
}

const button = (label: string, title: string, onClick: (choice: Choice) => void) => {
  const b = el("button", "vamisec-select-action", label)
  b.type = "button" // never submit the host's form
  b.title = title
  // Keep the selection: a click would otherwise clear it before we read it.
  b.addEventListener("mousedown", (e) => e.preventDefault())
  b.addEventListener("click", (e) => {
    e.preventDefault()
    e.stopPropagation()
    const choice = currentChoice() // the selection is still there on click
    hideBubble()
    if (choice) onClick(choice)
  })
  return b
}

// Grey, after a bar: the second, rarer choice.
const removeRuleButton = () => {
  const b = button("Remove rule", "Stop hiding this from now on (deletes your custom rule)", (c) => {
    if (c.kind === "custom") removeRule(c.value)
    if (c.kind === "restore" && c.custom) removeRule(c.custom, c.placeholder)
  })
  b.className = "vamisec-select-remove"
  return b
}

// The bubble for this choice (rebuilt only when what it offers changes).
const ensureBubble = (choice: Choice) => {
  const key = bubbleKey(choice)
  let bubble = ui.selectBubble
  if (!bubble || !document.body.contains(bubble)) {
    bubble = el("div", "vamisec-select-bubble")
    bubble.setAttribute("role", "toolbar")
    bubble.hidden = true
    document.body.appendChild(bubble)
    ui.selectBubble = bubble
  }
  if (bubble.dataset.kind === key) return bubble
  bubble.dataset.kind = key

  const logo = el("span", "vamisec-select-icon")
  logo.append(buildLogo())
  const restoreButton = () =>
    button("Restore", "Put the real value back here", (c) => {
      if (c.kind === "restore") restore(c.promptEl, c.placeholder, c.nth)
    })
  const hideButton = () =>
    button("Hide", "Hide it now and from now on (adds a custom rule)", (c) => {
      if (c.kind === "hide" || c.kind === "custom") hide(c.promptEl, c.value)
    })
  const actions =
    key === "hide"
      ? [hideButton()]
      : key === "detected"
        ? [
            button("Hide", "Hide it now", (c) => {
              if (c.kind === "detected") hideDetected(c.promptEl, c.value, c.type)
            })
          ]
      : key === "custom"
        ? [hideButton(), el("span", "vamisec-select-sep"), removeRuleButton()]
        : key === "restore-custom"
          ? [restoreButton(), el("span", "vamisec-select-sep"), removeRuleButton()]
          : [restoreButton()]
  bubble.setAttribute(
    "aria-label",
    key === "hide" || key === "detected"
      ? "VamiGuard: hide this text"
      : key === "custom"
        ? "VamiGuard: remove your rule for this text"
        : "VamiGuard: restore this value"
  )
  bubble.replaceChildren(logo, ...actions)
  return bubble
}

// Shows the bubble just below the selection, or hides it.
const update = () => {
  const choice = currentChoice()
  if (!choice) return hideBubble()
  const rect = choice.range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return hideBubble()
  const bubble = ensureBubble(choice)
  const theme = ui.monitorFooter?.root.getAttribute("data-theme")
  if (theme) bubble.setAttribute("data-theme", theme)
  bubble.hidden = false
  const w = bubble.offsetWidth
  const h = bubble.offsetHeight
  const left = Math.min(
    window.innerWidth - w - GAP,
    Math.max(GAP, rect.left + rect.width / 2 - w / 2)
  )
  // BELOW the selection: sites draw their own format toolbar above it
  // (ChatGPT: link, bold, italic). Above only when there is no room below.
  const top =
    rect.bottom + GAP + h <= window.innerHeight - GAP ? rect.bottom + GAP : rect.top - h - GAP
  bubble.style.left = `${left}px`
  bubble.style.top = `${top}px`
}

// Listens once per page. The bubble follows the selection as it changes.
export const startSelectionHide = () => {
  if (ui.selectBubbleOn) return
  ui.selectBubbleOn = true
  let frame = 0
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  document.addEventListener("selectionchange", schedule)
  document.addEventListener("dblclick", onDoubleClick)
  window.addEventListener("scroll", schedule, true)
  window.addEventListener("resize", schedule)
}
