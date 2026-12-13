// Test-only helpers. The redactor keeps its state in module-level objects
// (src/redactor/state.ts), so every test must start from a clean slate or
// placeholder numbers (<PHONE_1> vs <PHONE_2>) leak between tests.

import {
  counters,
  freedPlaceholders,
  mappingByOriginal,
  mappingByPlaceholder,
  handHidden,
  notSensitive,
  prefs,
  reviewPlaceholders
} from "../src/redactor/state"

export type Prefs = typeof prefs

// Every detector on, no custom patterns: the extension's default settings.
const DEFAULT_PREFS: Prefs = {
  redactorEnabled: true,
  redactEmailsEnabled: true,
  redactPhonesEnabled: true,
  redactCreditCardsEnabled: true,
  redactPasswordsEnabled: true,
  redactTokensEnabled: true,
  redactCustomPatternsEnabled: true,
  redactSsnEnabled: true,
  redactIpv4Enabled: true,
  redactPassportEnabled: true,
  redactHighEntropyEnabled: true,
  scanFilesEnabled: true,
  protectionMode: "regex",
  nerModel: "gliner", // played by tests/fakeModel.ts
  nationalCountries: [
    "FR", "DE", "US", "TN", "MA", "SA", "AE", "KW", "QA", "BH", "OM", "EG", "DZ", "LY", "MR"
  ],
  customRules: [],
  customRegexes: []
}

export const resetState = (overrides: Partial<Prefs> = {}) => {
  mappingByOriginal.clear()
  mappingByPlaceholder.clear()
  freedPlaceholders.clear()
  reviewPlaceholders.clear()
  notSensitive.clear()
  handHidden.clear()
  for (const type of Object.keys(counters) as (keyof typeof counters)[]) {
    counters[type] = 0
  }
  Object.assign(prefs, DEFAULT_PREFS, overrides)
}
