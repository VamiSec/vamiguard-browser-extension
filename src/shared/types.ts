export type RiskLevel = "green" | "yellow" | "red"

export interface PhishingRequest {
  sender_email: string
  sender_name?: string
  receiver_email?: string
  subject?: string
  body_text: string
}

export interface PhishingResponse {
  risk: RiskLevel
  score: number
  summary: string
  signals?: string[]
  checks?: Array<{
    label: string
    status: "pass" | "fail" | "info"
    detail?: string
  }>
}

export interface CustomRule {
  id: string
  name: string
  kind: "text" | "regex"
  pattern: string
  enabled: boolean
}

export interface Settings {
  customRules?: CustomRule[]
  // National packs to run, in the order ticked (first wins a tie). Not set
  // until the user chooses: the browser language decides meanwhile.
  nationalCountries?: string[]
  redactIpv4: boolean
  redactSsn: boolean
  redactPassport: boolean
  enablePiiRedactor: boolean
  redactEmails: boolean
  redactPhones: boolean
  redactCreditCards: boolean
  redactPasswords: boolean
  redactTokens: boolean
  redactCustomPatterns: boolean
  scanFiles: boolean
  // "regex" = Layer 1 only, "enhanced" = Layer 1 + Layer 2 (names, addresses...).
  protectionMode?: "regex" | "enhanced"
  // Layer 2 model chosen from the footer (src/redactor/layers/ner/models.ts).
  nerModel?: string
  uiActiveTab: "pii" | "phishing"
  customPatterns: string[]
  customRegexPatterns: string[]
  uiTheme: "light" | "dark" | "system"
  apiBaseUrl: string
  apiToken: string
}

// ---------- Company policy (managed mode) ----------
// The contract with the Enterprise console: keep in sync with
// vamiguard-entreprise/src/lib/db/types.ts.

// What to do when a data type is found; "off" = not checked at all.
export type PolicyAction = "alert" | "redact" | "block" | "off"
// Whether employees may use an AI site.
export type SiteRule = "allow" | "warn" | "block"

export type PolicyDataType =
  | "email"
  | "phone"
  | "credit_card"
  | "password"
  | "api_key"
  | "national_id"
  | "passport"
  | "ip_address"
  | "names_addresses"

// Company words: keywords, a regex pattern, or a list (from a CSV).
export interface CompanyDetector {
  id: string
  name: string
  kind: "keywords" | "pattern" | "list"
  values?: string[]
  pattern?: string
  action: PolicyAction
}

export interface Policy {
  schema: 1
  workspaceId: string
  version: number
  publishedAt: string // ISO date
  publishedBy: string
  dataTypes: Partial<Record<PolicyDataType, PolicyAction>>
  groupOverrides?: Record<string, Record<string, PolicyAction>>
  companyDetectors: CompanyDetector[]
  aiSites: { domain: string; name: string; rule: SiteRule }[]
  otherAiSites: SiteRule
  nationalPacks?: string[] // e.g. ["de", "fr"]
  allowPersonalRules: boolean
}

// Saved under "managed" in chrome.storage.local once the extension joined a company.
export interface ManagedState {
  workspaceId: string
  companyName: string
  email: string
  deviceId: string
  deviceToken: string // secret from the server at join, sent as "Authorization: Bearer" on every call
  group?: string // the employee's group, for groupOverrides
  installedByIt?: boolean // linked by Intune: no "Leave company"
  itCode?: string // the company code IT set, to notice when it changes
  serverUrl?: string // the Enterprise server, when IT set one
  policy: Policy | null
}
