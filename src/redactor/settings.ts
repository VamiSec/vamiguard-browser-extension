// ROLE: keep `prefs` (in memory) in sync with the settings the user saved in
// the popup (chrome.storage), with the company policy on top when managed.
//
// loadSettings()          -> read them once at start-up
// watchSettingsChanges()  -> apply later changes live, no page reload needed

import { rebuildCustomRegexes } from "./layers/rules/customPatterns"
import { findNerModel } from "./layers/ner/models"
import { savedCountries } from "./layers/rules/national/types"
import { getPromptElement } from "./prompt/findPrompt"
import { getCustomRules } from "../shared/rules"
import { effectiveSettings } from "../shared/policy"
import { prefs } from "./state"
import { setUiVisible } from "./ui/mappingsPanel"
import { checkAndAlert, startMonitoring, stopMonitoring } from "./ui/monitor"

// TypeScript helper: "the names of the on/off fields in `prefs`".
type BooleanPref = {
  [K in keyof typeof prefs]: (typeof prefs)[K] extends boolean ? K : never
}[keyof typeof prefs]

// Each on/off switch: its name in the saved settings -> its name in `prefs`.
// (The master switch, enablePiiRedactor, is handled separately below.)
const TOGGLES: Array<[settingKey: string, prefKey: BooleanPref]> = [
  ["redactEmails", "redactEmailsEnabled"],
  ["redactPhones", "redactPhonesEnabled"],
  ["redactCreditCards", "redactCreditCardsEnabled"],
  ["redactPasswords", "redactPasswordsEnabled"],
  ["redactTokens", "redactTokensEnabled"],
  ["redactCustomPatterns", "redactCustomPatternsEnabled"],
  ["redactSsn", "redactSsnEnabled"],
  ["redactIpv4", "redactIpv4Enabled"],
  ["redactPassport", "redactPassportEnabled"],
  ["redactHighEntropy", "redactHighEntropyEnabled"],
  ["scanFiles", "scanFilesEnabled"]
]

// First load. Anything not explicitly set to `false` counts as ON.
export const loadSettings = async () => {
  try {
    const settings = await effectiveSettings()
    prefs.customRules = getCustomRules(settings)
    prefs.nationalCountries = savedCountries(settings.nationalCountries, navigator.language)
    prefs.redactorEnabled = settings.enablePiiRedactor !== false
    prefs.protectionMode = settings.protectionMode === "enhanced" ? "enhanced" : "regex"
    prefs.nerModel = findNerModel(settings.nerModel).id
    for (const [settingKey, prefKey] of TOGGLES) {
      prefs[prefKey] = (settings as any)[settingKey] !== false
    }
    rebuildCustomRegexes()
  } catch {
    // Storage unavailable: fall back to "everything on, no custom patterns".
    prefs.customRules = []
    prefs.customRegexes = []
    prefs.redactorEnabled = true
    for (const [, prefKey] of TOGGLES) prefs[prefKey] = true
  }
}

// Called whenever the popup saves new settings, so changes apply instantly
// without reloading the page.
export const watchSettingsChanges = () => {
  if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return

  chrome.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName !== "local" || !(changes.settings || changes.managed)) return
    const next: any = await effectiveSettings()

    prefs.customRules = getCustomRules(next)
    prefs.nationalCountries = savedCountries(next.nationalCountries, navigator.language)
    prefs.protectionMode = next.protectionMode === "enhanced" ? "enhanced" : "regex"
    prefs.nerModel = findNerModel(next.nerModel).id

    // Master switch: start or stop monitoring right away.
    if (typeof next.enablePiiRedactor === "boolean") {
      const wasEnabled = prefs.redactorEnabled
      prefs.redactorEnabled = next.enablePiiRedactor
      if (!prefs.redactorEnabled && wasEnabled) stopMonitoring()
      else if (prefs.redactorEnabled && !wasEnabled) {
        const p = getPromptElement()
        if (p) startMonitoring(p)
      }
    }

    for (const [settingKey, prefKey] of TOGGLES) {
      if (typeof next[settingKey] === "boolean") prefs[prefKey] = next[settingKey]
    }

    rebuildCustomRegexes()
    try {
      checkAndAlert()
    } catch {
      /* ignore */
    }
    setUiVisible(prefs.redactorEnabled)
  })
}
