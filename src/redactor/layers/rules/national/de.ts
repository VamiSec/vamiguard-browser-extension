// ROLE: the Germany pack. Data only - checks live in checks.ts.

import { ID_CARD, PASSPORT, TAX_ID, VAT } from "./keywords"
import { SEP, digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const DE_PACK: NationalDetector[] = [
  {
    // VAT number (USt-IdNr): DE + 9 digits, e.g. DE 136 695 976
    type: "DE_VAT",
    country: "DE",
    pattern: pattern(`DE${SEP}${digits(9)}`),
    check: "de_vat",
    keywords: [...VAT, "ust-idnr"],
    keywordRequired: false,
    priority: 1
  },
  {
    // Pension insurance number: 2 digits + birth date + letter + 3 digits,
    // e.g. 65 170839 J 003
    type: "DE_PENSION_NO",
    country: "DE",
    pattern: pattern(`\\d{2}${SEP}\\d{6}${SEP}[A-Z]${SEP}\\d{3}`),
    check: "de_pension_no",
    keywords: [
      "rentenversicherungsnummer",
      "sozialversicherungsnummer",
      "rvnr",
      "svnr",
      "versicherungsnummer"
    ],
    keywordRequired: false,
    priority: 1
  },
  {
    // Tax ID (Steuer-ID): 11 digits, e.g. 86 095 742 719
    type: "DE_TAX_ID",
    country: "DE",
    pattern: pattern(digits(11)),
    check: "de_tax_id",
    keywords: [...TAX_ID, "steuerid", "identifikationsnummer", "idnr"],
    keywordRequired: false, // 1 random 11-digit number in 300 passes
    priority: 2
  },
  {
    // ID card / passport number: 9 characters (+ optional check digit) from
    // an alphabet without vowels, at least one digit, e.g. T22000129
    type: "DE_ID_DOC",
    country: "DE",
    pattern: pattern(
      `(?=[A-Z]*\\d)[CFGHJKLMNPRTVWXYZ][CFGHJKLMNPRTVWXYZ0-9]{8}\\d?`
    ),
    check: "de_id_doc",
    keywords: [...PASSPORT, ...ID_CARD, "ausweisnummer"],
    keywordRequired: true, // 9-character form has no check digit
    priority: 3
  }
]
