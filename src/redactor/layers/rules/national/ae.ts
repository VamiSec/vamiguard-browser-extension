// ROLE: the United Arab Emirates pack. Data only - checks live in checks.ts.
// (UAE IBANs, AE..., are found by the IBAN detector.)

import { ID_CARD, TAX_ID, VAT } from "./keywords"
import { SEP, digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const AE_PACK: NationalDetector[] = [
  {
    // Emirates ID: 784 + birth year + 7 digits + Luhn digit,
    // e.g. 784-1990-1234567-6. The fixed 784 prefix makes it very specific.
    type: "AE_EMIRATES_ID",
    country: "AE",
    pattern: pattern(`784${SEP}\\d{4}${SEP}\\d{7}${SEP}\\d`),
    check: "ae_emirates_id",
    keywords: [...ID_CARD, "emirates id", "الهوية الإماراتية"],
    keywordRequired: false,
    priority: 1
  },
  {
    // Tax registration number (TRN), 15 digits. No check.
    type: "AE_TRN",
    country: "AE",
    pattern: pattern(digits(15)),
    keywords: [...VAT, ...TAX_ID],
    keywordRequired: true,
    priority: 3
  }
]
