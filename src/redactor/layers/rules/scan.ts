// ROLE: Layer 1 - scan(text) returns every sensitive value the rules find.
//
// It never changes the text and never creates placeholders: it only reports
// findings (see ../finding.ts). Layer 3 decides and replaces.
//
// Steps run IN ORDER (finders.ts) and the first one to claim a piece of text
// keeps it. Each step reads a "view" of the text where values claimed by the
// earlier steps count as ONE word (like the old <EMAIL_1> placeholder did),
// so the nearby-word checks (context.ts) see the same words as before.

import type { Finding } from "../finding"
import { getSteps } from "./finders"

interface View {
  text: string
  // The parts of `text` that are not claimed, and where they start in the
  // original text.
  segments: { viewStart: number; viewEnd: number; start: number }[]
}

// The original text with every claimed value swapped for a one-word marker.
const buildView = (text: string, claimed: Finding[]): View => {
  const sorted = [...claimed].sort((a, b) => a.start - b.start)
  let view = ""
  const segments: View["segments"] = []
  let pos = 0
  for (const f of sorted) {
    segments.push({ viewStart: view.length, viewEnd: view.length + f.start - pos, start: pos })
    view += text.slice(pos, f.start) + `<${f.types[0].type}_0>`
    pos = f.end
  }
  segments.push({ viewStart: view.length, viewEnd: view.length + text.length - pos, start: pos })
  view += text.slice(pos)
  return { text: view, segments }
}

// A span in the view back to the original text. null when it touches a marker.
const toOriginal = (view: View, start: number, end: number) => {
  const seg = view.segments.find((s) => s.viewStart <= start && end <= s.viewEnd)
  if (!seg) return null
  return { start: seg.start + start - seg.viewStart, end: seg.start + end - seg.viewStart }
}

// Every value the rules find, in the order they were claimed (step order,
// then reading order). Only the detectors switched on in the popup run.
export const scan = (text: string): Finding[] => {
  const claimed: Finding[] = []
  for (const step of getSteps()) {
    if (!step.enabled()) continue
    const view = buildView(text, claimed)
    for (const span of step.find(view.text)) {
      const pos = toOriginal(view, span.start, span.end)
      if (!pos || pos.end <= pos.start) continue
      claimed.push({
        ...pos,
        value: text.slice(pos.start, pos.end),
        layer: 1,
        types: [{ type: span.type, score: 1 }]
      })
    }
  }
  return claimed
}
