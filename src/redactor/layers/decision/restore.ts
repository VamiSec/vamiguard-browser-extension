// ROLE: the reverse of redaction - turning placeholders back into the
// original values, and deciding when that is safe to do.

import {
  PLACEHOLDER_GLUED_AFTER,
  PLACEHOLDER_GLUED_BEFORE,
  PLACEHOLDER_REGEX
} from "../../config"
import { mappingByPlaceholder } from "../../state"

// "foo<EMAIL_1>bar" -> "foo <EMAIL_1> bar" so the placeholder matches cleanly.
export const padPlaceholders = (text: string) =>
  text
    .replace(PLACEHOLDER_GLUED_BEFORE, "$1 $2")
    .replace(PLACEHOLDER_GLUED_AFTER, "$1 $2")

// Replaces every known placeholder in `text` with its original value.
export const restoreText = (text: string, pad = false) => {
  if (pad) text = padPlaceholders(text)
  return text.replace(
    PLACEHOLDER_REGEX,
    (placeholder) => mappingByPlaceholder.get(placeholder) ?? placeholder
  )
}

// Makes two texts comparable: drops invisible characters and collapses
// whitespace, because chat editors add/remove those on their own.
export const normalizeText = (text: string) =>
  text.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim()

// Safe to "Restore All" only if the user hasn't edited the redacted text since.
export const canRestore = (
  currentText: string,
  storedRedacted: string | null
) => {
  if (!storedRedacted) return true
  if (normalizeText(currentText) === normalizeText(storedRedacted)) return true
  const placeholders = storedRedacted.match(PLACEHOLDER_REGEX) || []
  if (!placeholders.length) return false
  return placeholders.every((placeholder) => currentText.includes(placeholder))
}
