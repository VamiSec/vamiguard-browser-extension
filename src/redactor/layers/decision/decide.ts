// ROLE: Layer 3 - decides what to hide, then hides it.
//
//   decide(findings)               merge overlaps, then mark each value sure
//                                  or not sure. Pure: changes nothing.
//   replaceFindings(text, decided) swap each value for its placeholder.
//
// Human in the loop: a value we are NOT sure about is hidden anyway (nothing
// leaks), and its placeholder is listed in `review` so the user can check it
// and put it back if it is not sensitive. Once the user says so, the value is
// in `notSensitive` and decide() drops it. See docs/layers-plan.md.

import type { Finding } from "../finding"
import { getOrCreatePlaceholder } from "./placeholders"

// TEMP limits until Maher A's GLiNER numbers: "sure" = the best score is at
// least SURE_SCORE and at least SURE_GAP ahead of the next type.
export const SURE_SCORE = 0.7
export const SURE_GAP = 0.15

export interface DecidedFinding extends Finding {
  sure: boolean
}

const overlaps = (a: Finding, b: Finding) => a.start < b.end && b.start < a.end

// Layer 1 values are always sure (score 1, one type).
const isSure = (f: Finding) => {
  const [best, next] = f.types
  return best.score >= SURE_SCORE && best.score - (next?.score ?? 0) >= SURE_GAP
}

// 0. Drop the values the user said are not sensitive (`notSensitive`).
// 1. Merge: when two findings overlap, the longer one wins; on a tie, Layer 1
//    wins. A value found by both layers is kept once.
// 2. Sure or not sure.
// The kept findings stay in the order they came in (Layer 1's claim order,
// then Layer 2), so placeholder numbers stay the same as before.
export const decide = (
  findings: Finding[],
  notSensitive: ReadonlySet<string> = new Set()
): DecidedFinding[] => {
  const ranked = findings
    .filter((f) => !notSensitive.has(f.value))
    .map((f, order) => ({ f, order }))
    .sort(
      (a, b) =>
        b.f.end - b.f.start - (a.f.end - a.f.start) ||
        a.f.layer - b.f.layer ||
        a.order - b.order
    )
  const kept: { f: Finding; order: number }[] = []
  for (const r of ranked) {
    if (!kept.some((k) => overlaps(k.f, r.f))) kept.push(r)
  }
  return kept
    .sort((a, b) => a.order - b.order)
    .map(({ f }) => ({ ...f, sure: isSure(f) }))
}

// Swaps every decided value for its placeholder. Placeholders are handed out
// in the findings' order, then swapped in from the end of the text so the
// earlier offsets stay correct. `created` collects the NEW placeholders (for
// "Redacted 3 items"); `review` lists the placeholders of the values we are
// not sure about.
export const replaceFindings = (
  text: string,
  decided: DecidedFinding[],
  created?: string[]
) => {
  const swaps = decided.map((f) => {
    const { type } = f.types[0]
    // A value first seen as something else gets its own <PHONE_n>.
    const canReuse =
      type === "PHONE"
        ? (existing: string) => existing.startsWith("<PHONE_")
        : undefined
    return {
      ...f,
      placeholder: getOrCreatePlaceholder(type, f.value, created, canReuse)
    }
  })
  let redacted = text
  for (const s of [...swaps].sort((a, b) => b.start - a.start)) {
    redacted = redacted.slice(0, s.start) + s.placeholder + redacted.slice(s.end)
  }
  const review = [
    ...new Set(swaps.filter((s) => !s.sure).map((s) => s.placeholder))
  ]
  return { redacted, review }
}
