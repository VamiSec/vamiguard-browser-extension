// ROLE: the Morocco pack. Data only - checks live in checks.ts.
// (Moroccan IBANs, MA64..., are found by the IBAN detector.)

import { BANK, ID_CARD } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const MA_PACK: NationalDetector[] = [
  {
    // Bank account (RIB), 24 digits, e.g. 001 810 0078000201106202 21
    type: "MA_RIB",
    country: "MA",
    pattern: pattern(digits(24)),
    check: "ma_rib",
    keywords: BANK,
    keywordRequired: false, // the whole number must be divisible by 97
    priority: 2
  },
  {
    // Company ID (ICE), 15 digits, e.g. 000230990000079
    type: "MA_ICE",
    country: "MA",
    pattern: pattern(digits(15)),
    check: "ma_ice",
    keywords: ["ice", "identifiant commun de l'entreprise", "المعرف الموحد للمقاولة"],
    keywordRequired: false, // the whole number must be divisible by 97
    priority: 2
  },
  {
    // Identity card (CIN / CNIE): 1-2 letters + 5-6 digits, e.g. BE123456.
    // No check.
    type: "MA_CIN",
    country: "MA",
    pattern: pattern(`[A-Z]{1,2}\\d{5,6}`),
    keywords: ID_CARD,
    keywordRequired: true,
    priority: 3
  }
]
