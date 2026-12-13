// ROLE: creating and reusing placeholders (<EMAIL_1>, <TOKEN_2>, ...).
//
// This is the ONLY place that writes to the mapping tables in state.ts, which
// keeps them consistent: same secret in = same placeholder out, so the AI sees
// "<EMAIL_1>" every time the same address appears.

import { PLACEHOLDER_REGEX, type PlaceholderType } from "../../config"
import {
  counters,
  freedPlaceholders,
  mappingByOriginal,
  mappingByPlaceholder
} from "../../state"

// True if `text` contains at least one placeholder.
// PLACEHOLDER_REGEX is global, so .test() remembers where it stopped; reset it.
export const hasPlaceholder = (text: string) => {
  PLACEHOLDER_REGEX.lastIndex = 0
  return PLACEHOLDER_REGEX.test(text)
}

// Next free placeholder of this type, reusing a number the user freed first.
export const makePlaceholder = (type: PlaceholderType) => {
  const reusable = Array.from(freedPlaceholders).find((ph) =>
    ph.startsWith(`<${type}_`)
  )
  if (reusable) {
    freedPlaceholders.delete(reusable)
    return reusable
  }  counters[type] += 1
  return `<${type}_${counters[type]}>`
}

// Forgets a placeholder (its value went back into the prompt): the number is
// free again, and the NEXT placeholder of that type takes it before any new
// number. <CUSTOM_1> and <CUSTOM_2> in use, <CUSTOM_1> freed -> the next one
// is <CUSTOM_1>, the one after is <CUSTOM_3> (2 is still taken).
export const freePlaceholder = (placeholder: string) => {
  const original = mappingByPlaceholder.get(placeholder)
  mappingByPlaceholder.delete(placeholder)
  if (original !== undefined) mappingByOriginal.delete(original)
  freedPlaceholders.add(placeholder)
}

// The placeholder for `original`: reuse the one we already gave it, or create
// and record a new one. New placeholders are pushed onto `created` so the UI
// can say "Redacted 3 items".
export const getOrCreatePlaceholder = (
  type: PlaceholderType,
  original: string,
  created?: string[],
  canReuse: (existing: string) => boolean = () => true
) => {
  const existing = mappingByOriginal.get(original)
  if (existing && canReuse(existing)) {
    freedPlaceholders.delete(existing)
    return existing
  }
  const placeholder = makePlaceholder(type)
  mappingByOriginal.set(original, placeholder)
  mappingByPlaceholder.set(placeholder, original)
  freedPlaceholders.delete(placeholder)
  if (created) created.push(placeholder)
  return placeholder
}
