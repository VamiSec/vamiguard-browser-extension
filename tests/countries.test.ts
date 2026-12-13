// The country selection: which packs run before the user chooses (browser
// language), how a saved choice is read back, and that the popup lists every
// country exactly once.

import { describe, expect, it } from "vitest"

import {
  COUNTRIES,
  defaultCountries,
  savedCountries
} from "../src/redactor/layers/rules/national/types"
import { countrySummary, GROUPS } from "../src/popup/countries"

describe("defaultCountries (from the browser language)", () => {
  it.each([
    ["fr-FR", ["FR"]],
    ["fr", ["FR"]],
    ["de-DE", ["DE"]],
    ["en-US", ["US"]],
    ["ar-TN", ["TN"]],
    ["ar-SA", ["SA"]],
    ["fr-MA", ["MA"]] // the region wins over the language
  ])("%s -> %j", (language, expected) => {
    expect(defaultCountries(language)).toEqual(expected)
  })

  it.each(["en-GB", "ar", "", "zz-ZZ"])("%s -> every country", (language) => {
    expect(defaultCountries(language)).toEqual([...COUNTRIES])
  })
})

describe("savedCountries", () => {
  it("keeps the user's choice in the order ticked", () => {
    expect(savedCountries(["TN", "FR"], "de-DE")).toEqual(["TN", "FR"])
  })

  it("an empty choice means IBAN only, not the default", () => {
    expect(savedCountries([], "fr-FR")).toEqual([])
  })

  it("drops unknown codes", () => {
    expect(savedCountries(["FR", "XX", 42], "fr-FR")).toEqual(["FR"])
  })

  it("not chosen yet -> the browser language decides", () => {
    expect(savedCountries(undefined, "ar-TN")).toEqual(["TN"])
  })
})

describe("popup country list", () => {
  it("lists every country exactly once", () => {
    const listed = GROUPS.flatMap((g) => g.countries.map(([code]) => code))
    expect([...listed].sort()).toEqual([...COUNTRIES].sort())
  })

  it.each([
    [[...COUNTRIES], "All 15"],
    [["FR", "TN"], "FR, TN"],
    [[], "IBAN only"]
  ] as const)("summary %j -> %s", (selected, expected) => {
    expect(countrySummary([...selected])).toBe(expected)
  })
})
