// ROLE: the IBAN detector. Not tied to a country: always on.

import { BANK } from "./keywords"
import { pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const IBAN_PACK: NationalDetector[] = [
  {
    // 2 letters + 2 check digits + 11-30 letters/digits, compact or in
    // groups: FR76 3000 6000 0112 3456 7890 189. The pattern can run into the
    // next word ("... 189 merci"); findNationalMatches trims it back.
    type: "IBAN",
    country: "ALL",
    pattern: pattern(`[A-Z]{2}\\d{2}(?: ?[A-Z0-9]){11,30}`),
    check: "iban_mod97",
    keywords: BANK,
    keywordRequired: false,
    priority: 1
  }
]
