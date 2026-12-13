// ROLE: the France pack. Data only - checks live in checks.ts.

import { ID_CARD, PASSPORT, VAT } from "./keywords"
import { SEP, digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const FR_PACK: NationalDetector[] = [
  {
    // VAT number: FR + 2-digit key + SIREN, e.g. FR 40 303265045
    type: "FR_VAT",
    country: "FR",
    pattern: pattern(`FR${SEP}\\d{2}${SEP}${digits(9)}`),
    check: "fr_vat_key",
    keywords: [...VAT, "tva intracommunautaire"],
    keywordRequired: false,
    priority: 1
  },
  {
    // Social security number, 15 characters in groups:
    // sex, year, month, department (2A/2B = Corsica), commune, order, key.
    // e.g. 1 51 02 46 102 043 25
    type: "FR_NIR",
    country: "FR",
    pattern: pattern(
      `[12478]${SEP}\\d{2}${SEP}\\d{2}${SEP}(?:\\d{2}|2[AB])${SEP}\\d{3}${SEP}\\d{3}${SEP}\\d{2}`
    ),
    check: "nir_key",
    keywords: ["nir", "secu", "securite sociale", "carte vitale", "insee", "social security"],
    keywordRequired: false,
    priority: 2
  },
  {
    // Establishment number, 14 digits, e.g. 732 829 320 00074
    type: "FR_SIRET",
    country: "FR",
    pattern: pattern(digits(14)),
    check: "siret_luhn",
    keywords: ["siret"],
    keywordRequired: true, // Luhn passes 1 random number in 10
    priority: 3
  },
  {
    // Company number, 9 digits, e.g. 732 829 320
    type: "FR_SIREN",
    country: "FR",
    pattern: pattern(digits(9)),
    check: "siren_luhn",
    keywords: ["siren"],
    keywordRequired: true, // Luhn passes 1 random number in 10
    priority: 3
  },
  {
    // Passport: 2 digits + 2 letters + 5 digits, e.g. 09AB12345. No check.
    type: "FR_PASSPORT",
    country: "FR",
    pattern: pattern(`\\d{2}[A-Z]{2}\\d{5}`),
    keywords: PASSPORT,
    keywordRequired: true,
    priority: 3
  },
  {
    // Identity card (CNI): 12 digits (before 2021) or 9 letters/digits with
    // at least one digit (since 2021). No check.
    type: "FR_ID_CARD",
    country: "FR",
    pattern: pattern(`\\d{12}|(?=[A-Z]*\\d)[A-Z0-9]{9}`),
    keywords: [...ID_CARD, "carte nationale d'identite"],
    keywordRequired: true,
    priority: 3
  }
]
