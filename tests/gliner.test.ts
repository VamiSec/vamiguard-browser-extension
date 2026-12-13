import { describe, expect, it } from "vitest"

import { buildInputs, decodeSpans, splitWords } from "../src/redactor/layers/ner/gliner/spans"

// Layer 2, GLiNER maths without the model: words, inputs, decoding.

const logit = (p: number) => Math.log(p / (1 - p)) // inverse of sigmoid

// Fake model output [1, words, maxWidth, labels], all at 1%, except `hits`.
const scores = (
  words: number,
  maxWidth: number,
  labels: number,
  hits: { start: number; width: number; label: number; p: number }[]
) => {
  const out = new Float32Array(words * maxWidth * labels).fill(logit(0.01))
  for (const h of hits) out[(h.start * maxWidth + h.width) * labels + h.label] = logit(h.p)
  return out
}

describe("splitWords", () => {
  it("keeps the character offsets of every word", () => {
    const text = "Hi, John Smith!"
    const words = splitWords(text)
    expect(words.map((w) => w.text)).toEqual(["Hi", ",", "John", "Smith", "!"])
    for (const w of words) expect(text.slice(w.start, w.end)).toBe(w.text)
  })

  it("splits like Python GLiNER: accented letters stay in their word", () => {
    expect(splitWords("Jürgen Müller, Straße").map((w) => w.text)).toEqual(["Jürgen", "Müller", ",", "Straße"])
    expect(splitWords("maher_93 lukas-dev42 😀,").map((w) => w.text)).toEqual(["maher_93", "lukas-dev42", "😀", ","])
  })
})

describe("buildInputs", () => {
  // Fake tokenizer: one id per character, so "ab" -> [97, 98].
  const encodeWord = (word: string) => [...word].map((c) => c.charCodeAt(0))

  it("puts the prompt first and numbers only the first sub-token of each text word", () => {
    const words = splitWords("ab c")
    const { inputIds, wordsMask } = buildInputs(words, ["x"], encodeWord, 1, 2, 3)
    // [CLS] <<ENT>> x <<SEP>> a b c [SEP]
    expect(inputIds).toEqual([1, ...encodeWord("<<ENT>>"), 120, ...encodeWord("<<SEP>>"), 97, 98, 99, 2])
    expect(wordsMask.slice(-4)).toEqual([1, 0, 2, 0])
    expect(wordsMask.slice(0, -4).every((m) => m === 0)).toBe(true)
  })

  it("lists every span start x width, clamped to the last word", () => {
    const { spanIdx, numSpans } = buildInputs(splitWords("a b"), ["x"], encodeWord, 1, 2, 3)
    expect(numSpans).toBe(6)
    expect(spanIdx).toEqual([0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1])
  })
})

describe("decodeSpans", () => {
  const text = "Call John Smith at Acme"
  const words = splitWords(text) // Call John Smith at Acme
  const labels = ["person", "organization"]

  it("turns a high score into character offsets and a label", () => {
    const out = scores(5, 3, 2, [{ start: 1, width: 1, label: 0, p: 0.9 }])
    const [span, ...rest] = decodeSpans(out, words, labels, 3, 0.5, false)
    expect(rest).toEqual([])
    expect(text.slice(span.start, span.end)).toBe("John Smith")
    expect(span.label).toBe("person")
    expect(span.score).toBeCloseTo(0.9)
  })

  it("drops scores under the threshold and spans past the last word", () => {
    const out = scores(5, 3, 2, [
      { start: 4, width: 0, label: 1, p: 0.4 },
      { start: 4, width: 2, label: 1, p: 0.99 } // "Acme" + 2 words: past the end
    ])
    expect(decodeSpans(out, words, labels, 3, 0.5, false)).toEqual([])
    expect(decodeSpans(out, words, labels, 3, 0.3, false).map((s) => text.slice(s.start, s.end))).toEqual(["Acme"])
  })

  it("keeps the best of two overlapping spans", () => {
    const out = scores(5, 3, 2, [
      { start: 1, width: 1, label: 0, p: 0.9 }, // John Smith
      { start: 2, width: 0, label: 0, p: 0.7 } // Smith
    ])
    expect(decodeSpans(out, words, labels, 3, 0.5, false).map((s) => text.slice(s.start, s.end))).toEqual(["John Smith"])
  })

  it("keeps two spans that only touch", () => {
    const touching = splitWords("John Smith,") // "Smith" ends where "," starts
    const out = scores(3, 3, 2, [
      { start: 0, width: 1, label: 0, p: 0.9 }, // John Smith
      { start: 2, width: 0, label: 1, p: 0.6 } // ,
    ])
    expect(decodeSpans(out, touching, labels, 3, 0.5, false)).toHaveLength(2)
  })

  it("multiLabel: the same span can keep several labels", () => {
    const out = scores(5, 3, 2, [
      { start: 4, width: 0, label: 1, p: 0.8 },
      { start: 4, width: 0, label: 0, p: 0.6 }
    ])
    expect(decodeSpans(out, words, labels, 3, 0.5, false).map((s) => s.label)).toEqual(["organization"])
    expect(decodeSpans(out, words, labels, 3, 0.5, true).map((s) => s.label).sort()).toEqual(["organization", "person"])
  })
})
