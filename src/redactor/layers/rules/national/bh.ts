// ROLE: the Bahrain pack. Data only - no documented checks.
// (Bahraini IBANs, BH..., are found by the IBAN detector.)

import { ID_CARD, TAX_ID, VAT } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const BH_PACK: NationalDetector[] = [
  {
    // Personal number (CPR), 9 digits. No check.
    type: "BH_CPR",
    country: "BH",
    pattern: pattern(digits(9)),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  },
  {
    // VAT number, 15 digits. No check.
    type: "BH_VAT",
    country: "BH",
    pattern: pattern(digits(15)),
    keywords: [...VAT, ...TAX_ID],
    keywordRequired: true,
    priority: 3
  }
]
