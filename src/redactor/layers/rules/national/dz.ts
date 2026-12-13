// ROLE: the Algeria pack. Data only - no public checks.

import { ID_CARD, TAX_ID } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const DZ_PACK: NationalDetector[] = [
  {
    // National identification number (NIN), 18 digits (decree 10-210).
    // Its 2-digit key has no public algorithm.
    type: "DZ_NIN",
    country: "DZ",
    pattern: pattern(digits(18)),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  },
  {
    // Tax number (NIF), 15 digits, or 20 for a secondary establishment.
    type: "DZ_NIF",
    country: "DZ",
    pattern: pattern(`${digits(20)}|${digits(15)}`),
    keywords: TAX_ID,
    keywordRequired: true,
    priority: 3
  }
]
