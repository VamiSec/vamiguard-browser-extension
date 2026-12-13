// ROLE: the United States pack. Data only - checks live in checks.ts.
// (SSN keeps its own older detector in patterns.ts for now.)

import { PASSPORT } from "./keywords"
import { digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

const ITIN_KEYWORDS = ["itin", "taxpayer identification"]

export const US_PACK: NationalDetector[] = [
  {
    // Medicare number, fixed letter/digit layout, e.g. 1EG4-TE5-MK73
    type: "US_MBI",
    country: "US",
    pattern: pattern(`[1-9][A-Z][A-Z0-9]\\d-?[A-Z][A-Z0-9]\\d-?[A-Z]{2}\\d{2}`),
    check: "us_mbi",
    keywords: ["mbi", "medicare"],
    keywordRequired: false,
    priority: 1
  },
  {
    // ITIN written with dashes, e.g. 912-70-1234. US phones are 3-3-4,
    // so a 3-2-4 number starting with 9 needs no keyword.
    type: "US_ITIN",
    country: "US",
    pattern: pattern(`9\\d{2}-\\d{2}-\\d{4}`),
    check: "us_itin",
    keywords: ITIN_KEYWORDS,
    keywordRequired: false,
    priority: 2
  },
  {
    // ITIN without dashes, e.g. 912701234: looks like any 9-digit number.
    type: "US_ITIN",
    country: "US",
    pattern: pattern(`9\\d{8}`),
    check: "us_itin",
    keywords: ITIN_KEYWORDS,
    keywordRequired: true,
    priority: 3
  },
  {
    // Bank routing number, 9 digits, e.g. 021000021
    type: "US_ROUTING",
    country: "US",
    pattern: pattern(digits(9)),
    check: "aba_routing",
    keywords: ["routing", "aba", "rtn", "transit number"],
    keywordRequired: true, // the check passes ~4% of random numbers
    priority: 3
  },
  {
    // Employer ID, e.g. 12-3456789
    type: "US_EIN",
    country: "US",
    pattern: pattern(`\\d{2}-?\\d{7}`),
    check: "us_ein",
    keywords: ["ein", "fein", "employer identification", "federal tax id", "tax id"],
    keywordRequired: true, // prefix list only, no check digit
    priority: 3
  },
  {
    // Passport: 9 digits, or 1 letter + 8 digits (next-generation). No check.
    type: "US_PASSPORT",
    country: "US",
    pattern: pattern(`[A-Z]\\d{8}|\\d{9}`),
    keywords: PASSPORT,
    keywordRequired: true,
    priority: 3
  }
]
