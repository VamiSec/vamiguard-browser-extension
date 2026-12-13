// ROLE: constants shared by the whole redactor. Nothing in here changes at
// runtime (for things that change, see state.ts).
//
// Defines the placeholder types, the regexes that recognise placeholders, the
// DOM ids of the UI we inject, and the list of sites we run on.

import { NATIONAL_TYPES } from "./layers/rules/national/types"

// Every kind of value we can swap for a placeholder like <EMAIL_1>.
// The national ones (<FR_SIRET_1>, <IBAN_1>, ...) are listed in
// layers/rules/national/types.ts. PERSON, ADDRESS and ORGANIZATION come from Layer 2 (ner/).
export const PLACEHOLDER_TYPES = [
  "EMAIL",
  "PHONE",
  "CC",
  "PASSWORD",
  "CUSTOM",
  "TOKEN",
  "SSN",
  "IPV4",
  "PASSPORT",
  "PERSON",
  "ADDRESS",
  "ORGANIZATION",
  ...NATIONAL_TYPES
] as const

export type PlaceholderType = (typeof PLACEHOLDER_TYPES)[number]

const TYPES_ALTERNATION = PLACEHOLDER_TYPES.join("|")

// Matches a placeholder such as <EMAIL_1>. Global, so remember `lastIndex`
// (see hasPlaceholder in layers/decision/placeholders.ts).
export const PLACEHOLDER_REGEX = new RegExp(
  `<(${TYPES_ALTERNATION})_\\d+>`,
  "g"
)

// Same placeholders, but only when glued to a neighbouring character.
// Used to add a space so "foo<EMAIL_1>bar" becomes "foo <EMAIL_1> bar".
export const PLACEHOLDER_GLUED_BEFORE = new RegExp(
  `(\\S)(<(?:${TYPES_ALTERNATION})_\\d+>)`,
  "g"
)
export const PLACEHOLDER_GLUED_AFTER = new RegExp(
  `(<(?:${TYPES_ALTERNATION})_\\d+>)(\\S)`,
  "g"
)

// DOM ids / classes of the UI we inject into the page.
export const LIST_ID = "vamisec-redact-list" // the side "Mappings" panel
export const STYLE_ID = "vamisec-style"
export const BADGE_CONTAINER_ID = "vamisec-badge-container"
export const REDACT_BTN_ID = "vamisec-redact-btn"

// Sites the extension is allowed to run on.
export const SUPPORTED_HOSTS = [
  "chatgpt.com",
  "claude.ai",
  "gemini.google.com",
  "grok.com",
  "m365.cloud.microsoft",
  "copilot.microsoft.com",
  "copilot.cloud.microsoft",
  "chat.deepseek.com"
]

// Copilot lives on three domains and needs special handling in several places.
export const isCopilotHost = () =>
  window.location.hostname === "copilot.microsoft.com" ||
  window.location.hostname === "copilot.cloud.microsoft" ||
  window.location.hostname === "m365.cloud.microsoft"
