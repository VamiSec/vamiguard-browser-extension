// ROLE: the Libya pack. Data only - checks live in checks.ts.

import { ID_CARD } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const LY_PACK: NationalDetector[] = [
  {
    // National number, 12 digits: gender (1/2) + birth year + serial,
    // e.g. 119901234567
    type: "LY_NATIONAL_NO",
    country: "LY",
    pattern: pattern(digits(12)),
    check: "ly_national_no",
    keywords: ID_CARD,
    keywordRequired: true, // structure only, no check digit
    priority: 3
  }
]
