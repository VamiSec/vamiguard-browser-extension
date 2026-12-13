// ROLE: one finder per kind of sensitive value - the checks that used to live
// in redaction/redactors.ts, without the replacing.
//
// A finder reads a text and returns WHERE the values are (`Span[]`). It never
// changes the text and never creates placeholders. scan.ts runs the steps
// below IN ORDER and decides who keeps each piece of text.
//
// Every finder follows the same recipe as before:
//   find a match -> skip if already a placeholder -> validate it -> report it.

import { PLACEHOLDER_REGEX, type PlaceholderType } from "../../config"
import { handHidden, prefs } from "../../state"
import {
  IPV4_KEYWORDS,
  PHONE_KEYWORDS,
  SSN_KEYWORDS,
  contextAllowsPhone,
  getNearbyWords
} from "./context"
import { escapeRegExp } from "./customPatterns"
import { findNationalMatches } from "./national"
import {
  BEARER_TOKEN_REGEX,
  CC_REGEX,
  EMAIL_REGEX,
  HIGH_ENTROPY_REGEX,
  IPV4_REGEX,
  PASSPORT_REGEX,
  PASSWORD_VALUE_REGEX,
  PHONE_REGEX,
  SSN_REGEX,
  TOKEN_REGEXES,
  TOKEN_VALUE_REGEX
} from "./patterns"
import {
  isHighEntropySecret,
  isValidIPv4,
  isValidLuhn,
  isValidPassport,
  isValidSSN
} from "./validators"

// One value found by a finder: `start`/`end` are offsets in the text it read.
export interface Span {
  start: number
  end: number
  type: PlaceholderType
}

// One step of Layer 1. `enabled` follows the popup switches.
export interface Step {
  enabled: () => boolean
  find: (text: string) => Span[]
}

// Every match of `regex` in `text`. The /d flag gives each group's position,
// for the "label = value" finders that only report the value.
const matchesOf = (regex: RegExp, text: string) => {
  const flags = regex.flags.includes("d") ? regex.flags : regex.flags + "d"
  return Array.from(text.matchAll(new RegExp(regex.source, flags)))
}

// True when the match sits inside something like "<EMAIL_1>" already.
const isInsidePlaceholder = (
  source: string,
  offset: number,
  matchLength: number
) => {
  const before = source.substring(Math.max(0, offset - 20), offset)
  const after = source.substring(
    offset + matchLength,
    Math.min(source.length, offset + matchLength + 20)
  )
  if (before.includes("<") && after.includes(">")) {
    const around = source.substring(
      Math.max(0, offset - 50),
      Math.min(source.length, offset + matchLength + 50)
    )
    if (PLACEHOLDER_REGEX.test(around)) return true
  }
  return false
}

// ─── Generic: every regex match that is not already a placeholder ────────────

const findAll = (regex: RegExp, type: PlaceholderType) => (text: string) =>
  matchesOf(regex, text)
    .filter((m) => m[0] && !PLACEHOLDER_REGEX.test(m[0]))
    .map((m) => ({ start: m.index!, end: m.index! + m[0].length, type }))

// ─── "label = value" style: report only the value, the label stays ───────────

// The whole value is hidden, quotes included: we cannot tell a quote around
// the password from a quote that is part of it, so nothing is left visible
// and Restore gives back exactly what the user wrote.
const findPasswordValues = (text: string): Span[] =>
  matchesOf(PASSWORD_VALUE_REGEX, text).flatMap((m) => {
    const clean = m[3].replace(/^["']|["']$/g, "")
    if (!clean || PLACEHOLDER_REGEX.test(clean)) return []
    const [start, end] = m.indices![3]
    return [{ start, end, type: "PASSWORD" as const }]
  })

// "api_key = abc..."
const findTokenValues = (text: string): Span[] =>
  matchesOf(TOKEN_VALUE_REGEX, text).flatMap((m) => {
    if (PLACEHOLDER_REGEX.test(m[3])) return []
    const [start, end] = m.indices![3]
    return [{ start, end, type: "TOKEN" as const }]
  })

// "Bearer abc...": the word "Bearer" stays.
const findBearerTokens = (text: string): Span[] =>
  matchesOf(BEARER_TOKEN_REGEX, text).flatMap((m) => {
    if (PLACEHOLDER_REGEX.test(m[1])) return []
    const [start, end] = m.indices![1]
    return [{ start, end, type: "TOKEN" as const }]
  })

// ─── Values the user hid by hand (ui/selectionHide.ts) ─────────────────────

// Whole occurrences only: "Falcon" is not found inside "Falconry".
const findHandHidden = (text: string): Span[] =>
  [...handHidden].flatMap((value) =>
    findAll(
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(value)}(?![\\p{L}\\p{N}])`, "gu"),
      "CUSTOM"
    )(text)
  )

// ─── National identifiers (packs + IBAN) ─────────────────────────────────────

// findNationalMatches already checked keyword + checksum.
const findNational = (text: string): Span[] =>
  findNationalMatches(text, prefs.nationalCountries).map((m) => ({
    start: m.start,
    end: m.end,
    type: m.type
  }))

// ─── Typed PII ───────────────────────────────────────────────────────────────

const findIPv4 = (text: string): Span[] =>
  matchesOf(IPV4_REGEX, text).flatMap((m) => {
    const match = m[0]
    const offset = m.index!
    if (PLACEHOLDER_REGEX.test(match)) return []
    if (isInsidePlaceholder(text, offset, match.length)) return []
    if (!isValidIPv4(match)) return []
    // Near "call"/"phone" but not "ip"/"server" -> it's a phone number, leave it.
    const nearby = getNearbyWords(text, offset)
    if (!IPV4_KEYWORDS.test(nearby) && PHONE_KEYWORDS.test(nearby)) return []
    return [{ start: offset, end: offset + match.length, type: "IPV4" as const }]
  })

const findCreditCards = (text: string): Span[] =>
  matchesOf(CC_REGEX, text).flatMap((m) => {
    const match = m[0]
    if (PLACEHOLDER_REGEX.test(match)) return []
    const digits = match.replace(/\D/g, "")
    if (digits.length < 13 || digits.length > 19) return []
    if (!isValidLuhn(digits)) return []
    return [{ start: m.index!, end: m.index! + match.length, type: "CC" as const }]
  })

const findSSN = (text: string): Span[] =>
  matchesOf(SSN_REGEX, text).flatMap((m) => {
    const match = m[0]
    const offset = m.index!
    if (PLACEHOLDER_REGEX.test(match)) return []
    if (isInsidePlaceholder(text, offset, match.length)) return []
    if (!isValidSSN(match)) return []
    // Near "call"/"phone" but not "ssn" -> it's a phone number, leave it.
    const nearby = getNearbyWords(text, offset)
    if (!SSN_KEYWORDS.test(nearby) && PHONE_KEYWORDS.test(nearby)) return []
    return [{ start: offset, end: offset + match.length, type: "SSN" as const }]
  })

const findPhones = (text: string): Span[] =>
  matchesOf(PHONE_REGEX, text).flatMap((m) => {
    const match = m[0]
    const offset = m.index!
    if (PLACEHOLDER_REGEX.test(match)) return []
    if (!contextAllowsPhone(text, offset, match)) return []
    // E.164 caps phone numbers at 15 digits. Credit cards (13-19 digits) are
    // already claimed: the card step runs before this one.
    if (match.replace(/\D/g, "").length > 15) return []
    return [{ start: offset, end: offset + match.length, type: "PHONE" as const }]
  })

const findPassports = (text: string): Span[] =>
  matchesOf(PASSPORT_REGEX, text).flatMap((m) => {
    const match = m[0]
    if (PLACEHOLDER_REGEX.test(match)) return []
    if (!isValidPassport(match)) return []
    return [
      { start: m.index!, end: m.index! + match.length, type: "PASSPORT" as const }
    ]
  })

// Generic catch-all for unlabeled high-entropy credential strings (e.g. Azure
// client secrets, unlabeled API keys). Runs LAST so vendor-specific token
// regexes get first claim.
const findHighEntropy = (text: string): Span[] =>
  matchesOf(HIGH_ENTROPY_REGEX, text).flatMap((m) => {
    const match = m[0]
    if (PLACEHOLDER_REGEX.test(match)) return []
    if (!isHighEntropySecret(match)) return []
    return [{ start: m.index!, end: m.index! + match.length, type: "TOKEN" as const }]
  })

// ─── The order ───────────────────────────────────────────────────────────────

// ORDER MATTERS: an earlier step claims a value first, so a later (more
// generic) one never re-labels it. E.g. credit cards run before phones, and
// the generic high-entropy catch-all runs last. National identifiers run
// before cards, phones and passports, which would otherwise grab them (a
// SIRET passes Luhn, a NIR looks like a phone, an IBAN gets cut in half).
// Steps that loop over several regexes are one step per regex, because each
// regex used to see the text the previous one had changed.
export const getSteps = (): Step[] => [
  // The user's own choice comes first.
  { enabled: () => handHidden.size > 0, find: findHandHidden },
  { enabled: () => prefs.redactIpv4Enabled, find: findIPv4 },
  { enabled: () => prefs.redactPasswordsEnabled, find: findPasswordValues },
  { enabled: () => prefs.redactTokensEnabled, find: findTokenValues },
  { enabled: () => prefs.redactTokensEnabled, find: findBearerTokens },
  ...prefs.customRegexes.map((regex) => ({
    enabled: () => prefs.redactCustomPatternsEnabled,
    find: findAll(regex, "CUSTOM")
  })),
  ...TOKEN_REGEXES.map((regex) => ({
    enabled: () => prefs.redactTokensEnabled,
    find: findAll(regex, "TOKEN")
  })),
  { enabled: () => prefs.redactEmailsEnabled, find: findAll(EMAIL_REGEX, "EMAIL") },
  { enabled: () => true, find: findNational },
  { enabled: () => prefs.redactCreditCardsEnabled, find: findCreditCards },
  { enabled: () => prefs.redactSsnEnabled, find: findSSN },
  { enabled: () => prefs.redactPhonesEnabled, find: findPhones },
  { enabled: () => prefs.redactPassportEnabled, find: findPassports },
  { enabled: () => prefs.redactHighEntropyEnabled, find: findHighEntropy }
]
