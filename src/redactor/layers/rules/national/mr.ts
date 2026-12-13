// ROLE: the Mauritania pack. Data only - no documented checks.
// (Mauritanian IBANs, MR..., are found by the IBAN detector.)

import { ID_CARD } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const MR_PACK: NationalDetector[] = [
  {
    // National identification number (NNI), 10 digits (length not
    // officially confirmed). No check.
    type: "MR_NNI",
    country: "MR",
    pattern: pattern(digits(10)),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  }
]
