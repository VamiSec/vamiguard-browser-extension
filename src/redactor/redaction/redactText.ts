// ROLE: the MAIN ENTRY POINT of the redaction engine - text in, redacted text out.
//
// redactTextWithReport() does two things on the same input:
//   1. buildReport()  -> COUNTS what is sensitive (used for the red alert)
//   2. scan() (Layer 1) finds the values IN A FIXED ORDER, Layer 3
//      (decide + replaceFindings) swaps them for placeholders -> the safe text
//
// Both honour the on/off switches in `prefs` (state.ts).

import { PLACEHOLDER_REGEX } from "../config"
import { contextAllowsPhone } from "../layers/rules/context"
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
} from "../layers/rules/patterns"
import {
  isHighEntropySecret,
  isValidIPv4,
  isValidLuhn,
  isValidPassport,
  isValidSSN
} from "../layers/rules/validators"
import { findNationalMatches } from "../layers/rules/national"
import { prefs } from "../state"
import { scan } from "../layers/rules/scan"
import { decide, replaceFindings } from "../layers/decision/decide"

// How many values of each kind were found. A count above 0 triggers the alert.
export interface DetectionReport {
  emailCount: number
  phoneCount: number
  ccCount: number
  passwordCount: number
  tokenCount: number
  customCount: number
  ssnCount: number
  ipv4Count: number
  passportCount: number
  highEntropyCount: number
  nationalCount: number
}

// Counts regex matches that are not already placeholders.
const countMatches = (text: string, regex: RegExp) => {
  regex.lastIndex = 0
  let count = 0
  let m: RegExpExecArray | null = null
  while ((m = regex.exec(text)) !== null) {
    // Ignore "<EMAIL_1>" - it was already redacted.
    const full = m[0] || ""
    if (PLACEHOLDER_REGEX.test(full)) continue
    // Same check for any captured group (e.g. the value part of "key = <TOKEN_1>").
    let skip = false
    for (let i = 1; i < m.length; i++) {
      if (m[i] && PLACEHOLDER_REGEX.test(m[i])) {
        skip = true
        break
      }
    }
    if (skip) continue
    count += 1
    // Guard against an infinite loop on zero-length matches.
    if (regex.lastIndex === m.index) regex.lastIndex++
  }
  regex.lastIndex = 0
  return count
}

// How many of each kind of sensitive value are in `text` (only for the
// detectors the user has switched on). Does not change the text or create
// placeholders, so attached files are scanned with it too (files/).
// Each count below = "regex matches" minus "matches the validators reject".
export const buildReport = (text: string): DetectionReport => {
  const ipv4Count = prefs.redactIpv4Enabled
    ? Array.from(text.matchAll(IPV4_REGEX)).filter((m) =>
        isValidIPv4(m[0] || "")
      ).length
    : 0
  const emailCount = prefs.redactEmailsEnabled
    ? countMatches(text, EMAIL_REGEX)
    : 0
  const ssnCount = prefs.redactSsnEnabled
    ? Array.from(text.matchAll(SSN_REGEX)).filter((m) =>
        isValidSSN(m[0] || "")
      ).length
    : 0
  const phoneCount = prefs.redactPhonesEnabled
    ? Array.from(text.matchAll(PHONE_REGEX)).filter((m) => {
        const digits = (m[0] || "").replace(/\D/g, "")
        if (digits.length > 15) return false
        const idx = (m as any).index ?? -1
        if (idx >= 0 && !contextAllowsPhone(text, idx, m[0] || "")) return false
        return true
      }).length
    : 0
  const ccCount = prefs.redactCreditCardsEnabled
    ? Array.from(text.matchAll(CC_REGEX)).filter((m) => {
        const digits = (m[0] || "").replace(/\D/g, "")
        if (digits.length < 13 || digits.length > 19) return false
        return isValidLuhn(digits)
      }).length
    : 0
  const passwordCount = prefs.redactPasswordsEnabled
    ? countMatches(text, PASSWORD_VALUE_REGEX)
    : 0
  const tokenCount = prefs.redactTokensEnabled
    ? countMatches(text, TOKEN_VALUE_REGEX) +
      countMatches(text, BEARER_TOKEN_REGEX) +
      TOKEN_REGEXES.reduce((sum, regex) => sum + countMatches(text, regex), 0)
    : 0
  const customCount = prefs.redactCustomPatternsEnabled
    ? prefs.customRegexes.reduce(
        (sum, regex) => sum + countMatches(text, regex),
        0
      )
    : 0
  const passportCount = prefs.redactPassportEnabled
    ? Array.from(text.matchAll(PASSPORT_REGEX)).filter((m) =>
        isValidPassport(m[0] || "")
      ).length
    : 0
  const highEntropyCount = prefs.redactHighEntropyEnabled
    ? Array.from(text.matchAll(HIGH_ENTROPY_REGEX)).filter((m) =>
        isHighEntropySecret(m[0] || "")
      ).length
    : 0
  // National packs (and IBAN) are always on; the user picks the countries.
  const nationalCount = findNationalMatches(text, prefs.nationalCountries).length

  return {
    emailCount,
    phoneCount,
    ccCount,
    passwordCount,
    tokenCount,
    customCount,
    ssnCount,
    ipv4Count,
    passportCount,
    highEntropyCount,
    nationalCount
  }
}

// Returns the redacted text, the list of newly created placeholders, and a
// per-type report of what was found.
export const redactTextWithReport = (text: string) => {

  const created: string[] = []
  const report = buildReport(text)

  // Layer 1 finds the values (in a fixed order, see layers/rules/finders.ts),
  // then Layer 3 swaps them for placeholders. Layer 1 alone: see
  // layers/pipeline.ts for the full pipeline with Layer 2.
  const { redacted } = replaceFindings(text, decide(scan(text)), created)

  return { redacted, created, report }
}
