// ROLE: managed mode. Once the extension has joined a company (popup "Join
// your company"), that company's published policy wins over the employee's
// own settings, and the popup shows those settings locked.
//
// The employee's own settings are never overwritten: applyPolicy() builds the
// settings to follow from them + the policy, so "Leave company" gives them back.

import { getCustomRules } from "./rules"
import { settingsStore } from "./storage"
import type { CustomRule, ManagedState, Policy, PolicyAction, Settings } from "./types"

// The Enterprise console, https://enterprise.vamiguard.com by default. For local work,
// PLASMO_PUBLIC_ENTERPRISE_URL in .env.development points elsewhere (see .env.example). IT can also
// set serverUrl from Intune. Any address used must also be in host_permissions (package.json).
export const ENTERPRISE_URL = process.env.PLASMO_PUBLIC_ENTERPRISE_URL || "https://enterprise.vamiguard.com"

// Where this browser's company lives.
export const serverOf = (state?: Pick<ManagedState, "serverUrl"> | null) =>
  (state?.serverUrl || ENTERPRISE_URL).replace(/\/+$/, "")

// Policy data type -> the popup toggle it drives.
const TOGGLE_FOR = {
  email: "redactEmails",
  phone: "redactPhones",
  credit_card: "redactCreditCards",
  password: "redactPasswords",
  api_key: "redactTokens",
  national_id: "redactSsn",
  passport: "redactPassport",
  ip_address: "redactIpv4"
} as const

// ponytail: alert, redact and block all mean "hide it" for now; the extension
// only knows how to hide. Add warn/block behaviour when the content script has it.
const on = (action?: PolicyAction) => action !== undefined && action !== "off"

// The policy's actions for this employee's group (groupOverrides on top).
const actionsFor = (policy: Policy, group?: string): Record<string, PolicyAction> => ({
  ...policy.dataTypes,
  ...(group ? policy.groupOverrides?.[group] : undefined)
})

// Company detectors as custom rules: one regex rule per pattern, one exact-text
// rule per keyword or list value. Switched-off detectors are left out.
export const companyRules = (policy: Policy, group?: string): CustomRule[] => {
  const actions = actionsFor(policy, group)
  return (policy.companyDetectors ?? [])
    .filter((d) => on(actions[d.id] ?? d.action))
    .flatMap((d): CustomRule[] =>
      d.kind === "pattern"
        ? [{ id: `company_${d.id}`, name: d.name, kind: "regex" as const, pattern: d.pattern ?? "", enabled: true }]
        : (d.values ?? []).map((value, i) => ({
            id: `company_${d.id}_${i}`,
            name: `${d.name}: ${value}`,
            kind: "text" as const,
            pattern: value,
            enabled: true
          }))
    )
    .filter((r) => r.pattern.trim() !== "")
}

// The settings the employee can't change while this policy applies.
export const lockedKeys = (policy: Policy | null | undefined): Set<string> => {
  if (!policy) return new Set()
  const keys = new Set<string>(["enablePiiRedactor"])
  for (const [type, key] of Object.entries(TOGGLE_FOR)) if (type in policy.dataTypes) keys.add(key)
  if ("names_addresses" in policy.dataTypes) keys.add("protectionMode")
  if (Array.isArray(policy.nationalPacks)) keys.add("nationalCountries")
  if (!policy.allowPersonalRules) keys.add("customRules")
  if (policy.companyDetectors?.length) keys.add("redactCustomPatterns")
  return keys
}

// The employee's settings with the company policy applied on top.
export const applyPolicy = (settings: Settings, policy?: Policy | null, group?: string): Settings => {
  if (!policy) return settings
  const actions = actionsFor(policy, group)
  const out: Settings = { ...settings, enablePiiRedactor: true }
  for (const [type, key] of Object.entries(TOGGLE_FOR)) {
    if (type in actions) out[key] = on(actions[type])
  }
  if ("names_addresses" in actions) out.protectionMode = on(actions.names_addresses) ? "enhanced" : "regex"
  if (Array.isArray(policy.nationalPacks)) out.nationalCountries = policy.nationalPacks.map((c) => c.toUpperCase())
  const company = companyRules(policy, group)
  out.customRules = [...company, ...(policy.allowPersonalRules ? getCustomRules(settings) : [])]
  if (company.length) out.redactCustomPatterns = true
  out.customPatterns = []
  out.customRegexPatterns = []
  return out
}

export const managedStore = {
  async get(): Promise<ManagedState | null> {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return null
    const data = await chrome.storage.local.get(["managed"])
    return data?.managed ?? null
  },
  async set(value: ManagedState | null): Promise<void> {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return
    if (value) await chrome.storage.local.set({ managed: value })
    else await chrome.storage.local.remove("managed")
  }
}

// What the content script and the toolbar icon follow.
export const effectiveSettings = async (): Promise<Settings> => {
  const [settings, managed] = await Promise.all([settingsStore.get(), managedStore.get()])
  return applyPolicy(settings, managed?.policy, managed?.group)
}

const api = async <T>(server: string, path: string, init?: RequestInit): Promise<T> => {
  let res: Response
  try {
    res = await fetch(`${server}${path}`, init)
  } catch {
    throw new Error("Can't reach your company's VamiGuard server.")
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body?.error || `Server error ${res.status}`), { status: res.status })
  return body as T
}

// The server finds this browser's company from its token, not from anything we send.
// It also learns this extension's version and, when IT installed it, whether IT's
// settings are still on the PC ("missing" = someone removed them).
const fetchPolicy = async (server: string, deviceToken: string, it?: "ok" | "missing") =>
  (
    await api<{ policy: Policy }>(server, "/api/policies", {
      headers: {
        Authorization: `Bearer ${deviceToken}`,
        "X-VamiGuard-Version": chrome.runtime.getManifest().version,
        ...(it ? { "X-VamiGuard-It": it } : {})
      }
    })
  ).policy

// A random ID made once per install (kept until the extension is removed): the
// server keeps one device per install, so a second PC never replaces the first.
const installId = async (): Promise<string> => {
  const { installId: id } = await chrome.storage.local.get("installId")
  if (typeof id === "string" && id) return id
  const fresh = crypto.randomUUID()
  await chrome.storage.local.set({ installId: fresh })
  return fresh
}

// "Join your company": registers this browser, then downloads the live policy.
// From Intune (background.ts), with IT's server address and installedByIt.
export const joinCompany = async (
  companyCode: string,
  email: string,
  opts: { serverUrl?: string; installedByIt?: boolean; deviceName?: string } = {}
): Promise<ManagedState> => {
  const server = serverOf(opts)
  const joined = await api<{ workspace: { id: string; name: string }; deviceId: string; deviceToken: string; group: string }>(
    server,
    "/api/devices",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyCode: companyCode.trim(),
        email: email.trim(),
        browser: /Edg\//.test(navigator.userAgent) ? "Edge" : "Chrome",
        extensionVersion: chrome.runtime.getManifest().version,
        installId: await installId(),
        ...(opts.deviceName ? { deviceName: opts.deviceName } : {})
      })
    }
  )
  const state: ManagedState = {
    workspaceId: joined.workspace.id,
    companyName: joined.workspace.name,
    email: email.trim(),
    deviceId: joined.deviceId,
    deviceToken: joined.deviceToken,
    group: joined.group,
    ...(opts.serverUrl ? { serverUrl: opts.serverUrl } : {}),
    ...(opts.installedByIt ? { installedByIt: true, itCode: companyCode.trim() } : {}),
    policy: await fetchPolicy(server, joined.deviceToken)
  }
  await managedStore.set(state)
  return state
}

// Picks up a newly published version (popup open, and every 5 minutes from
// background.ts). Offline: keeps the last policy. Refused (401): the admin removed
// this browser, or it joined before tokens existed, so it leaves the company.
export const refreshPolicy = async (state: ManagedState): Promise<ManagedState | null> => {
  try {
    const it = state.installedByIt ? ((await itConfig()).companyCode?.trim() ? "ok" : "missing") : undefined
    const policy = await fetchPolicy(serverOf(state), state.deviceToken, it)
    if (policy.version === state.policy?.version) return state
    const next = { ...state, policy }
    await managedStore.set(next)
    return next
  } catch (e) {
    if ((e as { status?: number }).status !== 401) return state
    await managedStore.set(null)
    return null
  }
}

// What IT set from Intune (chrome.storage.managed, schema in
// assets/managed_schema.json). Empty when the extension wasn't installed by IT.
export interface ItConfig {
  companyCode?: string
  serverUrl?: string
  userEmail?: string
  deviceName?: string
}

export const itConfig = async (): Promise<ItConfig> => {
  try {
    // @types/chrome 0.0.258 types the promise form of get() as void
    return ((await (chrome.storage.managed?.get(null) as unknown as Promise<ItConfig>)) ?? {})
  } catch {
    return {}
  }
}

// Installed by IT with a company code: join by itself (again if IT changed the
// code or the address). Without an email the popup asks for it once.
export const joinFromIt = async (): Promise<ManagedState | null> => {
  const it = await itConfig()
  const code = it.companyCode?.trim()
  if (!code) return null
  const current = await managedStore.get()
  if (current?.installedByIt && current.itCode === code && (current.serverUrl ?? "") === (it.serverUrl ?? "")) return current
  const email = it.userEmail?.trim()
  if (!email) return null
  return joinCompany(code, email, { serverUrl: it.serverUrl, installedByIt: true, deviceName: it.deviceName?.trim() })
}
