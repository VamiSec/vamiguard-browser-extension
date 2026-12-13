// Data and wording for the country selection (no JSX, so tests can load it).

import { ALL_DETECTORS } from "../redactor/layers/rules/national"
import { COUNTRIES, type Country } from "../redactor/layers/rules/national/types"

export const GROUPS: { label: string; countries: [Country, string][] }[] = [
  { label: "Europe & US", countries: [["FR", "France"], ["DE", "Germany"], ["US", "United States"]] },
  {
    label: "North Africa",
    countries: [["TN", "Tunisia"], ["MA", "Morocco"], ["DZ", "Algeria"], ["LY", "Libya"], ["MR", "Mauritania"]]
  },
  {
    label: "Middle East",
    countries: [
      ["EG", "Egypt"], ["SA", "Saudi Arabia"], ["AE", "United Arab Emirates"], ["KW", "Kuwait"],
      ["QA", "Qatar"], ["BH", "Bahrain"], ["OM", "Oman"]
    ]
  }
]

// "FR" -> "nir · siren · siret · vat · passport · id card", from the packs
// themselves, so the list can't drift from what actually runs.
export const identifierList = (code: Country) =>
  [...new Set(ALL_DETECTORS.filter((d) => d.country === code).map((d) => d.type))].map((type) =>
    type.slice(3).replace(/_/g, " ").toLowerCase()
  )
export const identifiers = (code: Country) => identifierList(code).join(" · ")

// Main-screen summary of the choice: "FR, TN", "All 15", "IBAN only".
export const countrySummary = (selected: Country[]) =>
  selected.length === COUNTRIES.length
    ? `All ${COUNTRIES.length}`
    : selected.length
      ? selected.join(", ")
      : "IBAN only"
