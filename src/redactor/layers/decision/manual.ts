// ROLE: Layer 3, by hand - the user selects text in the prompt and hides it.
//
// hideByHand(text, value) swaps every occurrence of `value` for one <CUSTOM_n>
// placeholder (the same value always gets the same one). Occurrences inside a
// placeholder, or glued to a letter or digit ("Falcon" in "Falconry"), are left
// alone. hideFound(text, value, type) does the same for a value the layers
// already found, with its own type (<EMAIL_n>). restoreOne() puts the value
// back for one placeholder only.
// isCustomValue() / forgetRule(): a value hidden only because of the user's
// own rule, and removing that rule again.
// Pure text: the UI is in ui/selectionHide.ts.

import { escapeRegExp } from "../../../shared/rules"
import { PLACEHOLDER_REGEX, type PlaceholderType } from "../../config"
import { handHidden, notSensitive, prefs } from "../../state"
import { rebuildCustomRegexes } from "../rules/customPatterns"
import { getOrCreatePlaceholder } from "./placeholders"

export const hideByHand = (text: string, value: string, created?: string[]) => {
  const trimmed = value.trim()
  if (!trimmed) return { redacted: text, placeholder: null }
  // The user says it IS sensitive, even if they said otherwise before.
  notSensitive.delete(trimmed)
  handHidden.add(trimmed) // Layer 1 will keep finding it (layers/rules/finders.ts)
  const placeholder = getOrCreatePlaceholder("CUSTOM", trimmed, created)
  return { redacted: replaceWhole(text, trimmed, placeholder), placeholder }
}

// Hides NOW a value the layers already found (select all of it -> Hide), with the placeholder of its own type: an email stays
// <EMAIL_n>, never <CUSTOM_n>. No rule is added: its detector finds it anyway.
export const hideFound = (
  text: string,
  value: string,
  type: PlaceholderType,
  created?: string[]
) => {
  const trimmed = value.trim()
  if (!trimmed) return { redacted: text, placeholder: null }
  notSensitive.delete(trimmed)
  const placeholder = getOrCreatePlaceholder(type, trimmed, created)
  return { redacted: replaceWhole(text, trimmed, placeholder), placeholder }
}

// Every whole occurrence of `value` -> `placeholder`, never inside a
// placeholder and never glued to a letter or digit.
const replaceWhole = (text: string, trimmed: string, placeholder: string) => {
  const word = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(trimmed)}(?![\\p{L}\\p{N}])`,
    "gu"
  )
  // Replace only between placeholders, never inside one.
  let redacted = ""
  let last = 0
  for (const m of text.matchAll(new RegExp(PLACEHOLDER_REGEX.source, "g"))) {
    redacted += text.slice(last, m.index).replace(word, placeholder) + m[0]
    last = (m.index ?? 0) + m[0].length
  }
  redacted += text.slice(last).replace(word, placeholder)
  return redacted
}

// True if `value` is hidden only because the user asked for it: hidden by
// hand, or an exact-text custom rule. Those are the only values whose rule can
// be removed from a selection (a regex rule matches many values, a built-in
// detector is not a rule).
export const isCustomValue = (value: string) => {
  const v = value.trim()
  return (
    v !== "" &&
    (handHidden.has(v) ||
      prefs.customRules.some((r) => r.kind === "text" && r.pattern.trim() === v))
  )
}

// Stops hiding `value` from now on (this tab): drops it from the values hidden
// by hand and from the exact-text custom rules. The caller saves the rules.
// Placeholders already in the prompt are not touched here.
export const forgetRule = (value: string) => {
  const v = value.trim()
  handHidden.delete(v)
  prefs.customRules = prefs.customRules.filter(
    (r) => !(r.kind === "text" && r.pattern.trim() === v)
  )
  rebuildCustomRegexes()
}

// Puts `value` back for ONE occurrence of `placeholder` (the `nth`, from 0),
// and leaves the others hidden. Returns the text unchanged if there is no such
// occurrence.
export const restoreOne = (
  text: string,
  placeholder: string,
  nth: number,
  value: string
) => {
  let seen = -1
  let at = -1
  for (let i = text.indexOf(placeholder); i !== -1; i = text.indexOf(placeholder, i + placeholder.length)) {
    seen += 1
    if (seen === nth) {
      at = i
      break
    }
  }
  if (at === -1) return text
  return text.slice(0, at) + value + text.slice(at + placeholder.length)
}
