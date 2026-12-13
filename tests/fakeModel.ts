// Test-only: plays GLiNER behind chrome.runtime.sendMessage, so Layer 2
// (layers/ner/scan.ts) runs without the offscreen page or the model.
// It finds a few known values with made-up scores, one span per type, the
// way the real model answers with multiLabel.

import { vi } from "vitest"

import type { Span } from "../src/redactor/layers/ner/gliner/spans"

const FAKE_ENTITIES: { value: string; types: [label: string, score: number][] }[] = [
  { value: "Jean Dupont", types: [["person", 0.91], ["address", 0.03]] },
  { value: "Amira Bello", types: [["person", 0.88], ["address", 0.05]] },
  // A tie: Layer 3 should ask the user about this one.
  { value: "12 rue de la Paix", types: [["address", 0.45], ["person", 0.4]] },
  { value: "Acme Corp", types: [["organization", 0.86], ["person", 0.1]] }
]

export const fakeSpans = (text: string): Span[] =>
  FAKE_ENTITIES.flatMap(({ value, types }) => {
    const spans: Span[] = []
    for (let start = text.indexOf(value); start !== -1; start = text.indexOf(value, start + 1)) {
      for (const [label, score] of types) spans.push({ start, end: start + value.length, label, score })
    }
    return spans
  })

vi.stubGlobal("chrome", {
  runtime: { sendMessage: async ({ text }: { text: string }) => ({ spans: fakeSpans(text) }) }
})
