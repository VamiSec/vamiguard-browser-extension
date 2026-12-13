// ROLE: the Saudi Arabia pack. Data only - checks live in checks.ts.
// (Saudi IBANs, SA..., are found by the IBAN detector.)

import { ID_CARD, TAX_ID, VAT } from "./keywords"
import { SEP, digits, pattern } from "./pattern"
import type { NationalDetector } from "./types"

export const SA_PACK: NationalDetector[] = [
  {
    // National ID (starts with 1) or Iqama (starts with 2), 10 digits,
    // e.g. 1234567897
    type: "SA_NATIONAL_ID",
    country: "SA",
    pattern: pattern(`[12](?:${SEP}\\d){9}`),
    check: "sa_national_id",
    keywords: ID_CARD,
    keywordRequired: true, // Luhn is weak, and US phone numbers start with 2 too
    priority: 3
  },
  {
    // VAT number, 15 digits starting and ending with 3, e.g. 300000000000003
    type: "SA_VAT",
    country: "SA",
    pattern: pattern(digits(15)),
    check: "sa_vat",
    keywords: [...VAT, ...TAX_ID],
    keywordRequired: true, // structure only, no check digit
    priority: 3
  }
]
