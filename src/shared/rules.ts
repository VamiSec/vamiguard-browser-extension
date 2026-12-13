// ROLE: the shape of a user's custom rule, plus helpers shared by the popup
// and the content script.
//
// Older versions stored two plain string lists (customPatterns for exact text,
// customRegexPatterns for regexes). getCustomRules() turns whatever is saved
// into CustomRule objects, so old data keeps working with no manual migration.

import type { CustomRule, Settings } from "./types"

export const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const newRuleId = () =>
  `r_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const isRule = (value: any): value is CustomRule =>
  value &&
  typeof value.id === "string" &&
  typeof value.pattern === "string" &&
  (value.kind === "text" || value.kind === "regex")

// Reads rules from saved settings: the new `customRules` list if present,
// otherwise the legacy string lists converted to rules.
export const getCustomRules = (
  settings: Partial<Settings> | null | undefined
): CustomRule[] => {
  if (!settings) return []
  if (Array.isArray(settings.customRules)) {
    return settings.customRules.filter(isRule).map((rule) => ({
      ...rule,
      name: rule.name || rule.pattern,
      enabled: rule.enabled !== false
    }))
  }
  const legacy = (list: unknown, kind: CustomRule["kind"]) =>
    (Array.isArray(list) ? list : [])
      .filter((p): p is string => typeof p === "string" && p.trim() !== "")
      .map((pattern, i) => ({
        id: `legacy_${kind}_${i}`,
        name: pattern.trim(),
        kind,
        pattern: pattern.trim(),
        enabled: true
      }))
  return [
    ...legacy(settings.customPatterns, "text"),
    ...legacy(settings.customRegexPatterns, "regex")
  ]
}

// The regex source a rule turns into. Exact text is escaped first.
export const ruleSource = (rule: Pick<CustomRule, "kind" | "pattern">) =>
  rule.kind === "text" ? escapeRegExp(rule.pattern.trim()) : rule.pattern.trim()

// Returns an error message when the rule cannot compile, otherwise null.
export const validateRule = (rule: Pick<CustomRule, "kind" | "pattern">) => {
  if (!rule.pattern.trim()) {
    return rule.kind === "text" ? "Enter the text to match." : "Enter a pattern."
  }
  try {
    new RegExp(ruleSource(rule), "g")
    return null
  } catch {
    return "Invalid pattern. Check the brackets."
  }
}
