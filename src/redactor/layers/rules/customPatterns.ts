// ROLE: compiles the user's OWN patterns (added in the popup) into regexes.
//
// The popup stores two lists of strings: plain words to hide, and raw regexes.
// Both are turned into RegExp objects once, so scanning is fast.

import { escapeRegExp, ruleSource } from "../../../shared/rules"
import { prefs } from "../../state"

// Makes text safe to put inside a regex ("a.b" must match "a.b", not "aXb").
// Re-exported because the mappings panel imports it from here.
export { escapeRegExp }

// Builds a global regex, or null if the user typed an invalid one.
const compile = (source: string): RegExp | null => {
  try {
    return new RegExp(source, "g")
  } catch {
    return null // invalid regex typed by the user: ignore it
  }
}

// Type guard so .filter() drops the nulls and TypeScript knows they're gone.
const isRegExp =(regex: RegExp | null): regex is RegExp => Boolean(regex)

// Rebuilds prefs.customRegexes from the enabled rules in prefs.customRules.
// Exact-text rules are escaped; regex rules are used as-is.
export const rebuildCustomRegexes = () => {
  prefs.customRegexes = prefs.customRules
    .filter((rule) => rule.enabled)
    .map((rule) => {
      const source = ruleSource(rule)
      return source ? compile(source) : null
    })
    .filter(isRegExp)
}
