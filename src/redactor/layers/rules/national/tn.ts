// ROLE: the Tunisia pack. Data only - checks live in checks.ts.
// (Tunisian IBANs, TN59..., are found by the IBAN detector.)

import { BANK, ID_CARD, TAX_ID } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

// The matricule fiscal is often written with slashes: 1234567A/P/M/000
const S = "[ ./-]?"
const CONTROL_LETTER = "[A-HJ-NP-TV-Z]" // never I, O or U

export const TN_PACK: NationalDetector[] = [
  {
    // Matricule fiscal, full form: 7 digits + control letter + VAT code +
    // category + establishment, e.g. 1234567A/P/M/000. Strict enough alone.
    type: "TN_TAX_ID",
    country: "TN",
    pattern: pattern(`\\d{7}${S}${CONTROL_LETTER}${S}[ABDNP]${S}[MPCNE]${S}\\d{3}`),
    check: "tn_tax_id",
    keywords: TAX_ID,
    keywordRequired: false,
    priority: 1
  },
  {
    // Bank account (RIB), 20 digits, e.g. 10 006 0351835984788 31
    type: "TN_RIB",
    country: "TN",
    pattern: pattern(digits(20)),
    check: "tn_rib",
    keywords: BANK,
    keywordRequired: false, // the whole number must be divisible by 97
    priority: 2
  },
  {
    // Matricule fiscal, short form: 7 digits + control letter, e.g. 1234567A.
    // Too common a shape on its own.
    type: "TN_TAX_ID",
    country: "TN",
    pattern: pattern(`\\d{7}${S}${CONTROL_LETTER}`),
    check: "tn_tax_id",
    keywords: TAX_ID,
    keywordRequired: true,
    priority: 3
  },
  {
    // Identity card (CIN), 8 digits, e.g. 05123456. No check.
    type: "TN_CIN",
    country: "TN",
    pattern: pattern(`\\d{8}`),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  }
]
