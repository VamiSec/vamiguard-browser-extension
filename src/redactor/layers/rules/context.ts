// ROLE: use the WORDS AROUND a match to decide what it really is.
//
// Digits alone are ambiguous: 219-09-9999 is an SSN next to the word "ssn" but
// a phone number next to "call". The phone regex also matches IPs and SSNs, so
// this file settles who gets which match.

import { prefs } from "../../state"

// Words that hint at what the nearby number is.
export const PHONE_KEYWORDS =
  /\b(phone|mobile|cell|tel|telephone|contact|call|fax|whatsapp|sms|number)\b/i
export const SSN_KEYWORDS = /\b(ssn|social.?security|sin|tax.?id|taxpayer)\b/i
export const IPV4_KEYWORDS =
  /\b(ip|ipv4|address|host|server|subnet|gateway|dns|cidr|network)\b/i

// The (up to) 4 words that come right before `index`.
export const getNearbyWords = (source: string, index: number): string => {
  const before = source.slice(0, index)
  const words = before.trim().split(/\s+/)
  return words.slice(-4).join(" ")
}

// Shape check: does this text look like a dotted IP (4 numbers, each <= 255)?
const looksLikeIPv4 = (match: string): boolean => {
  const parts = match.replace(/[\s-]/g, "").split(".")
  if (parts.length !== 4) return false
  return parts.every((p) => /^\d{1,3}$/.test(p) && parseInt(p) <= 255)
}

// Shape check: does this text look like 123-45-6789?
const looksLikeSSN = (match: string): boolean => {
  return /^\d{3}-\d{2}-\d{4}$/.test(match.trim())
}

// The phone regex is greedy and also matches IPs and SSNs. This decides
// whether a match should really be treated as a phone number.
export const contextAllowsPhone = (
  source: string,
  index: number,
  match: string
) => {
  // The characters right before / after the match.
  const before = index > 0 ? source[index - 1] : ""
  const after = source[index + match.length] || ""

  // Glued to a letter or dash ("abc123456789", "A-12345678") = part of an ID.
  if (/[A-Za-z\-]/.test(before)) return false
  if (/[A-Za-z]/.test(after)) return false

  const nearby = getNearbyWords(source, index)

  // It is shaped like an IP address:
  if (looksLikeIPv4(match)) {
    if (IPV4_KEYWORDS.test(nearby)) return false // "server 10.0.0.1" -> IP, not phone
    if (PHONE_KEYWORDS.test(nearby)) return true // "call 10.0.0.1"   -> phone
    if (prefs.redactIpv4Enabled) return false // IP detector will take it
  }

  // It is shaped like an SSN:
  if (looksLikeSSN(match)) {
    if (SSN_KEYWORDS.test(nearby)) return false // "ssn 123-45-6789" -> SSN
    if (PHONE_KEYWORDS.test(nearby)) return true // "tel 123-45-6789" -> phone
    if (prefs.redactSsnEnabled) return false // SSN detector will take it
  }

  return true
}
