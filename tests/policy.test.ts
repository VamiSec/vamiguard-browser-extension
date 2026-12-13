import { describe, expect, it } from "vitest"

import { applyPolicy, lockedKeys } from "../src/shared/policy"
import { defaultSettings } from "../src/shared/storage"
import type { Policy, Settings } from "../src/shared/types"
import example from "./examplePolicy.json"

// Managed mode: the company policy wins over the employee's own settings.

const policy = example as Policy
const mine: Settings = {
  ...defaultSettings,
  enablePiiRedactor: false,
  redactPhones: true,
  redactEmails: false,
  customRules: [{ id: "r1", name: "mine", kind: "text", pattern: "secret", enabled: true }]
}

describe("applyPolicy", () => {
  it("changes nothing without a policy", () => {
    expect(applyPolicy(mine, null)).toBe(mine)
  })

  it("lets the policy win", () => {
    const s = applyPolicy(mine, policy)
    expect(s.enablePiiRedactor).toBe(true)
    expect(s.redactEmails).toBe(true) // alert = still checked
    expect(s.redactPhones).toBe(false) // off
    expect(s.redactIpv4).toBe(false)
    expect(s.protectionMode).toBe("enhanced")
    expect(s.nationalCountries).toEqual(["DE", "FR"])
  })

  it("turns company words into rules and drops personal ones when not allowed", () => {
    const names = applyPolicy(mine, policy).customRules!.map((r) => r.pattern)
    expect(names).toEqual(["EMP-\\d{6}", "Falcon", "Orion"])
    const allowed = applyPolicy(mine, { ...policy, allowPersonalRules: true })
    expect(allowed.customRules!.map((r) => r.pattern)).toContain("secret")
  })

  it("applies the employee's group on top", () => {
    const s = applyPolicy(mine, policy, "Finance")
    expect(s.redactPhones).toBe(true)
    expect(s.customRules!.map((r) => r.pattern)).toEqual(["Falcon", "Orion"])
  })

  it("never changes the employee's own settings", () => {
    applyPolicy(mine, policy)
    expect(mine.enablePiiRedactor).toBe(false)
  })
})

describe("lockedKeys", () => {
  it("locks what the policy sets", () => {
    const keys = lockedKeys(policy)
    for (const k of ["enablePiiRedactor", "redactEmails", "protectionMode", "nationalCountries", "customRules"])
      expect(keys.has(k)).toBe(true)
    expect(keys.has("scanFiles")).toBe(false)
    expect(lockedKeys(null).size).toBe(0)
  })
})
