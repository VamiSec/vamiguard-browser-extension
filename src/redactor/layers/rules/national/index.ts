// ROLE: finds national identifiers (FR, DE, US, IBAN) in a text.
//
// findNationalMatches() is PURE: it reports what it found and where, and does
// not change the text or create placeholders. The same result can therefore
// drive both the red alert and the redaction, so the two never disagree.
//
// For each candidate number:
//   1. the pack's regex finds it
//   2. if the detector needs a keyword, one must be in the 4 words before it
//   3. the named check (checks.ts) must pass
// Each piece of text is claimed once; see `priority` in types.ts for who wins.

import { getNearbyWords } from "../context"
import { escapeRegExp } from "../customPatterns"
import { AE_PACK } from "./ae"
import { BH_PACK } from "./bh"
import { CHECKS } from "./checks"
import { DE_PACK } from "./de"
import { DZ_PACK } from "./dz"
import { EG_PACK } from "./eg"
import { FR_PACK } from "./fr"
import { IBAN_PACK } from "./iban"
import { KW_PACK } from "./kw"
import { LY_PACK } from "./ly"
import { MA_PACK } from "./ma"
import { MR_PACK } from "./mr"
import { OM_PACK } from "./om"
import { QA_PACK } from "./qa"
import { SA_PACK } from "./sa"
import { TN_PACK } from "./tn"
import type { Country, NationalDetector, NationalMatch } from "./types"
import { US_PACK } from "./us"

export const ALL_DETECTORS: NationalDetector[] = [
  ...IBAN_PACK,
  ...FR_PACK,
  ...DE_PACK,
  ...US_PACK,
  ...TN_PACK,
  ...MA_PACK,
  ...SA_PACK,
  ...AE_PACK,
  ...KW_PACK,
  ...QA_PACK,
  ...BH_PACK,
  ...OM_PACK,
  ...EG_PACK,
  ...DZ_PACK,
  ...LY_PACK,
  ...MR_PACK
]

// Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> 0-9. One character for
// one character, so positions in the converted text match the original.
const toLatinDigits = (text: string) =>
  text.replace(/[٠-٩۰-۹]/g, (d) =>
    String(d.charCodeAt(0) & 0xf)
  )

// "Sécurité" -> "securite", "d’identité" -> "d'identite", "إقامة" -> "اقامه":
// keywords match whatever the case, accents, apostrophe style, Arabic vowel
// marks, hamza on alef (removed with the accents), tatweel, ى/ي and ة/ه.
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ـ/g, "")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[’`]/g, "'")
    .toLowerCase()

// One regex per detector, built once: any of its keywords as a whole word,
// so "ein" does not match inside "kein".
const KEYWORD_REGEXES = new Map<NationalDetector, RegExp>(
  ALL_DETECTORS.map((detector) => {
    const words = detector.keywords.map((k) => escapeRegExp(normalize(k)))
    return [detector, new RegExp(`(?<![a-z0-9])(?:${words.join("|")})(?![a-z0-9])`)]
  })
)

const hasKeywordBefore = (detector: NationalDetector, text: string, index: number) =>
  KEYWORD_REGEXES.get(detector)!.test(normalize(getNearbyWords(text, index)))

// The match itself, then shorter versions cut at each space, dot or dash,
// longest first. Lets "FR76 ... 189 merci" fall back to "FR76 ... 189".
const withTrimmedEnds = (value: string) => {
  const versions = [value]
  for (let i = value.length - 1; i > 0; i -= 1) {
    if (/[ .-]/.test(value[i])) versions.push(value.slice(0, i))
  }
  return versions
}

// The accepted text for this regex match, or null if it is rejected.
const accept = (
  detector: NationalDetector,
  raw: string,
  text: string,
  start: number
): string | null => {
  if (detector.keywordRequired && !hasKeywordBefore(detector, text, start)) {
    return null
  }
  if (!detector.check) return raw // no check exists: the keyword decided
  const check = CHECKS[detector.check]
  return withTrimmedEnds(raw).find((value) => check(value)) ?? null
}

// Every national identifier in `text`, in reading order, for the ticked
// `countries` (IBAN is always included). The order of `countries` matters:
// when two countries' detectors want the same text, the first country wins.
export const findNationalMatches = (
  text: string,
  countries: readonly Country[]
): NationalMatch[] => {
  const rank = (country: Country | "ALL") =>
    country === "ALL" ? -1 : countries.indexOf(country)

  // Lower priority first, then the user's country order, then pack order.
  const detectors = ALL_DETECTORS.filter(
    (d) => d.country === "ALL" || countries.includes(d.country)
  )
    .map((detector, order) => ({ detector, order }))
    .sort(
      (a, b) =>
        a.detector.priority - b.detector.priority ||
        rank(a.detector.country) - rank(b.detector.country) ||
        a.order - b.order
    )
    .map(({ detector }) => detector)

  // Search a copy with Latin digits; report the ORIGINAL text, so the
  // placeholder maps back to exactly what the user typed.
  const latin = toLatinDigits(text)

  const found: NationalMatch[] = []
  for (const detector of detectors) {
    for (const m of latin.matchAll(detector.pattern)) {
      const start = m.index ?? 0
      const accepted = accept(detector, m[0], latin, start)
      if (!accepted) continue
      const end = start + accepted.length
      // Already claimed (even partly) by an earlier detector: skip.
      if (found.some((f) => start < f.end && f.start < end)) continue
      found.push({
        type: detector.type,
        country: detector.country,
        value: text.slice(start, end),
        start,
        end
      })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}
