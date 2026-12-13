// ROLE: the shape of one national detector, and the list of their names.
//
// A pack (fr.ts, de.ts, us.ts, iban.ts) is just an array of these entries:
// data only. The checksum CODE lives in checks.ts and is referred to by name.

import type { CheckName } from "./checks"

// Countries the user can tick in the popup. IBAN is not a country: it is
// always on (see "ALL" below).
export const COUNTRIES = [
  "FR", "DE", "US",
  "TN", "MA", "SA", "AE",
  "KW", "QA", "BH", "OM", "EG", "DZ", "LY", "MR"
] as const
export type Country = (typeof COUNTRIES)[number]

// Language with no region ("fr", "de", "en") -> its main country.
const LANGUAGE_COUNTRY: Record<string, Country> = { FR: "FR", DE: "DE", EN: "US" }

// Countries ticked before the user has chosen any, from the browser language:
// "fr-FR" -> FR, "ar-TN" -> TN, "de" -> DE. A region we have no pack for
// ("en-GB") or an unknown language ("ar") keeps every country on.
export const defaultCountries = (language = ""): Country[] => {
  const [lang, region] = language.toUpperCase().split("-")
  const match = region
    ? COUNTRIES.find((c) => c === region)
    : LANGUAGE_COUNTRY[lang]
  return match ? [match] : [...COUNTRIES]
}

// The user's saved choice, keeping only codes we know (a removed country or a
// hand-edited setting must not break detection). Not chosen yet -> default.
export const savedCountries = (saved: unknown, language?: string): Country[] =>
  Array.isArray(saved)
    ? saved.filter((c): c is Country => (COUNTRIES as readonly unknown[]).includes(c))
    : defaultCountries(language)

// Every national placeholder type, e.g. <FR_SIRET_1>.
export const NATIONAL_TYPES = [
  "IBAN",
  "FR_NIR",
  "FR_SIREN",
  "FR_SIRET",
  "FR_VAT",
  "FR_PASSPORT",
  "FR_ID_CARD",
  "DE_TAX_ID",
  "DE_VAT",
  "DE_PENSION_NO",
  "DE_ID_DOC",
  "US_ITIN",
  "US_EIN",
  "US_ROUTING",
  "US_PASSPORT",
  "US_MBI",
  "TN_CIN",
  "TN_RIB",
  "TN_TAX_ID",
  "MA_CIN",
  "MA_RIB",
  "MA_ICE",
  "SA_NATIONAL_ID",
  "SA_VAT",
  "AE_EMIRATES_ID",
  "AE_TRN",
  "KW_CIVIL_ID",
  "QA_QID",
  "BH_CPR",
  "BH_VAT",
  "OM_CIVIL_ID",
  "OM_VAT",
  "EG_NATIONAL_ID",
  "EG_TAX_ID",
  "DZ_NIN",
  "DZ_NIF",
  "LY_NATIONAL_NO",
  "MR_NNI"
] as const
export type NationalType = (typeof NATIONAL_TYPES)[number]

export interface NationalDetector {
  // Placeholder name: the value becomes <type_1>, <type_2>, ...
  type: NationalType
  country: Country | "ALL"
  // Finds candidates. Must have the /g flag (see pattern.ts).
  pattern: RegExp
  // Confirms a candidate. Omitted when the identifier has no check at all,
  // in which case a keyword is always required.
  check?: CheckName
  // Words that, in the 4 words before the number, confirm what it is.
  keywords: string[]
  // true  = the number only counts when a keyword is present
  //         (weak or no check: SIREN, routing number, passports, ...)
  // false = the check alone is enough; a keyword is extra confirmation
  keywordRequired: boolean
  // Who gets first claim when two detectors want the same text:
  //   1 = very specific formats: letters or a fixed prefix (IBAN, VAT,
  //       Emirates ID 784-...)
  //   2 = long checked numbers   3 = keyword-required numbers
  // Lower runs first.
  priority: 1 | 2 | 3
}

// One national number found in a text. `start`/`end` are string offsets,
// `value` is text.slice(start, end).
export interface NationalMatch {
  type: NationalType
  country: Country | "ALL"
  value: string
  start: number
  end: number
}
