// ROLE: the Kuwait pack. Data only - checks live in checks.ts.
// (Kuwaiti IBANs, KW..., are found by the IBAN detector.)

import { ID_CARD } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const KW_PACK: NationalDetector[] = [
  {
    // Civil ID, 12 digits: century + birth date + serial + check,
    // e.g. 290010112345
    type: "KW_CIVIL_ID",
    country: "KW",
    pattern: pattern(digits(12)),
    check: "kw_civil_id",
    keywords: ID_CARD,
    keywordRequired: true, // structure only, no verified checksum
    priority: 3
  }
]
