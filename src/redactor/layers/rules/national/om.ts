// ROLE: the Oman pack. Data only - checks live in checks.ts.

import { ID_CARD, TAX_ID, VAT } from "./keywords"
import { SEP, digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const OM_PACK: NationalDetector[] = [
  {
    // VAT number: OM + 10 digits, e.g. OM1234567890. The OM prefix makes
    // it specific enough on its own.
    type: "OM_VAT",
    country: "OM",
    pattern: pattern(`OM${SEP}${digits(10)}`),
    check: "om_vat",
    keywords: [...VAT, ...TAX_ID],
    keywordRequired: false,
    priority: 1
  },
  {
    // Civil number, 8 digits (length not officially confirmed). No check.
    type: "OM_CIVIL_ID",
    country: "OM",
    pattern: pattern(digits(8)),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  }
]
