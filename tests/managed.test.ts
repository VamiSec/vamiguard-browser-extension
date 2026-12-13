import { describe, expect, it } from "vitest"

import { eventsFromPlaceholders } from "../src/shared/events"
import type { ManagedState, Policy } from "../src/shared/types"
import { siteRuleFor } from "../src/redactor/ui/siteRule"
import example from "./examplePolicy.json"

const managed: ManagedState = {
  workspaceId: "ws_1sg",
  companyName: "VamiSec",
  email: "member@organization.example",
  deviceId: "dev_1",
  deviceToken: "test-token",
  policy: example as Policy
}

describe("siteRuleFor", () => {
  it("follows the listed rule, then otherAiSites", () => {
    expect(siteRuleFor(managed, "chat.deepseek.com")).toEqual({ rule: "block", name: "DeepSeek" })
    expect(siteRuleFor(managed, "chatgpt.com")).toEqual({ rule: "warn", name: "ChatGPT" })
  })
  it("allows everything when not managed", () => {
    expect(siteRuleFor(null, "chat.deepseek.com").rule).toBe("allow")
  })
})

describe("eventsFromPlaceholders", () => {
  it("counts per data type, never the values", () => {
    const events = eventsFromPlaceholders(["<EMAIL_1>", "<EMAIL_2>", "<FR_SIRET_1>", "<CUSTOM_1>"], "chatgpt.com")
    expect(events.map(({ dataType, count }) => [dataType, count])).toEqual([
      ["email", 2],
      ["national_id", 1],
      ["company", 1]
    ])
    expect(events.every((e) => e.site === "chatgpt.com" && e.outcome === "redacted")).toBe(true)
  })
})
