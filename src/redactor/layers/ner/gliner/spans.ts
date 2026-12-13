// ROLE: the GLiNER-specific maths around the model - text in, spans out.
// Pure: no ONNX Runtime here, so it can be tested without the model.
//
//   splitWords(text)     the text cut into words, with their character offsets
//   buildInputs(...)     the prompt "<<ENT>> person <<ENT>> address <<SEP>> words"
//                        as token ids, plus the masks the model needs
//   decodeSpans(...)     the model's scores -> { start, end, label, score }
//
// Adapted from GLiNER.js 0.0.19 (Knowledgator, Apache-2.0,
// https://github.com/Knowledgator/GLiNER.js), span-level models only.
// Two fixes so we match Python GLiNER, which the models were trained with:
// words use Unicode letters ("Müller" is one word, not "M" "ü" "ller"), and
// spans that only touch ("Smith" then ",") don't overlap.
// See docs/gliner-runtime-choice.md.

export interface Word {
  text: string
  start: number
  end: number
}

export interface Span {
  start: number // character offsets in the original text
  end: number // exclusive: value === text.slice(start, end)
  label: string
  score: number // 0..1
}

// Python's `\w+(?:[-_]\w+)*|\S`: in Python, \w is any letter, any number or "_".
const WORD = /[\p{L}\p{N}_]+(?:[-_][\p{L}\p{N}_]+)*|\S/gu

export const splitWords = (text: string): Word[] =>
  Array.from(text.matchAll(WORD), (m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length
  }))

// The model reads: [CLS] <<ENT>> label ... <<SEP>> word word ... [SEP].
// `wordsMask` numbers the first sub-token of every text word (1, 2, 3...) and
// is 0 everywhere else, so the model knows where each word starts.
export const buildInputs = (
  words: Word[],
  labels: string[],
  encodeWord: (word: string) => number[], // token ids, no [CLS]/[SEP]
  clsId: number,
  sepId: number,
  maxWidth: number
) => {
  const prompt = labels.flatMap((label) => ["<<ENT>>", label]).concat("<<SEP>>")
  const inputIds = [clsId]
  const wordsMask = [0]
  let wordNumber = 1
  ;[...prompt, ...words.map((w) => w.text)].forEach((word, i) => {
    encodeWord(word).forEach((id, sub) => {
      inputIds.push(id)
      wordsMask.push(i >= prompt.length && sub === 0 ? wordNumber++ : 0)
    })
  })
  inputIds.push(sepId)
  wordsMask.push(0)

  // Every candidate span: each start word, widths 0..maxWidth-1.
  const n = words.length
  const spanIdx: number[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < maxWidth; j++) spanIdx.push(i, Math.min(i + j, n - 1))
  }
  return { inputIds, wordsMask, spanIdx, numSpans: n * maxWidth }
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

// Same (start, end): a clash unless several labels are allowed.
// Otherwise a clash only if they share a character (`end` is exclusive).
const clash = (a: Span, b: Span, multiLabel: boolean) =>
  a.start === b.start && a.end === b.end
    ? !multiLabel
    : a.start < b.end && b.start < a.end

// `logits` is the model output, shaped [1, words, maxWidth, labels].
// Keeps every span at or above `threshold`, then the best non-clashing ones.
export const decodeSpans = (
  logits: ArrayLike<number>,
  words: Word[],
  labels: string[],
  maxWidth: number,
  threshold: number,
  multiLabel: boolean
): Span[] => {
  const found: Span[] = []
  for (let id = 0; id < logits.length; id++) {
    const startWord = Math.floor(id / (maxWidth * labels.length)) % words.length
    const endWord = startWord + (Math.floor(id / labels.length) % maxWidth)
    const score = sigmoid(logits[id])
    if (score < threshold || endWord >= words.length) continue
    found.push({
      start: words[startWord].start,
      end: words[endWord].end,
      label: labels[id % labels.length],
      score
    })
  }
  const kept: Span[] = []
  for (const span of found.sort((a, b) => b.score - a.score)) {
    if (!kept.some((k) => clash(span, k, multiLabel))) kept.push(span)
  }
  return kept.sort((a, b) => a.start - b.start)
}
