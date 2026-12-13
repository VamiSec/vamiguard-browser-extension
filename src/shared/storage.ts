import type { Settings } from "./types"

export const defaultSettings: Settings = {
  enablePiiRedactor: true,
  redactEmails: true,
  redactPhones: true,
  redactCreditCards: true,
  redactPasswords: true,
  redactTokens: true,
  redactCustomPatterns: true,
  redactIpv4: true,
  redactSsn: true,
  redactPassport: true,
  scanFiles: true,
  protectionMode: "regex",
  uiActiveTab: "pii",
  customPatterns: [],
  customRegexPatterns: [],
  uiTheme: "system",
  apiBaseUrl: "",
  
  apiToken: ""
}

export const settingsStore = {
  async get(): Promise<Settings> {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const data = await chrome.storage.local.get(["settings"])
      if (data?.settings) {
        return { ...defaultSettings, ...data.settings }
      }
    }
    return defaultSettings
  },
  async set(_value: Settings): Promise<void> {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ settings: _value })
    }
  }
}
