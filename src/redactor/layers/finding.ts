// ROLE: the one type every layer returns - one Finding = one sensitive value.
//
// Layers 1 (rules) and 2 (ner) only REPORT findings; they never change the
// text. Layer 3 (decision) is the only one that decides and replaces.
// See docs/layers-plan.md.

import type { PlaceholderType } from "../config"

export interface Finding {
  start: number // where it starts in the original text
  end: number // where it ends (exclusive): value === text.slice(start, end)
  value: string // the text itself, e.g. "john@acme.com"
  layer: 1 | 2 // which layer found it
  // Every type the layer gives for this value, best score first.
  // Layer 1: always one type with score 1. Layer 2: every type GLiNER gives.
  types: { type: PlaceholderType; score: number }[]
}
