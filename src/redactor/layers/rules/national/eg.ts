// ROLE: the Egypt pack. Data only - checks live in checks.ts.
// (Egyptian IBANs, EG..., are found by the IBAN detector.)

import { ID_CARD, TAX_ID } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const EG_PACK: NationalDetector[] = [
  {
    // National ID, 14 digits: century + birth date + governorate + serial +
    // check, e.g. 29001010123456. Century, real date and governorate code
    // together are strict enough on their own.
    type: "EG_NATIONAL_ID",
    country: "EG",
    pattern: pattern(digits(14)),
    check: "eg_national_id",
    keywords: ID_CARD,
    keywordRequired: false,
    priority: 2
  },
  {
    // Tax registration number, 9 digits, e.g. 123-456-789. No check.
    type: "EG_TAX_ID",
    country: "EG",
    pattern: pattern(digits(9)),
    keywords: TAX_ID,
    keywordRequired: true,
    priority: 3
  }
]
