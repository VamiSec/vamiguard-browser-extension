// ROLE: the Qatar pack. Data only - checks live in checks.ts.
// (Qatar has no VAT; Qatari IBANs, QA..., are found by the IBAN detector.)

import { ID_CARD } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const QA_PACK: NationalDetector[] = [
  {
    // Qatar ID (QID), 11 digits starting with 2 or 3, e.g. 29063412345
    type: "QA_QID",
    country: "QA",
    pattern: pattern(digits(11)),
    check: "qa_qid",
    keywords: ID_CARD,
    keywordRequired: true, // structure only
    priority: 3
  }
]
