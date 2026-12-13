// ROLE: loads GLiNER once and runs it on a text.
//
// One engine only: ONNX Runtime Web (WASM build) runs the model, and
// @huggingface/tokenizers (no dependencies) cuts the text into token ids.
// Nothing is fetched here: the caller hands over ORT, the model bytes, the
// two tokenizer files and where the extension keeps ORT's files.
//
// ORT is passed in, not imported: the bundler (Parcel) breaks every ORT
// build - it swaps `onnxruntime-web/wasm` for an empty module, chokes on
// `import.meta`, and turns ORT's own import(url) into require(url). Like
// pdf.js, ORT's files are copied unchanged (package.json manifest,
// web_accessible_resources) and the page loads ort.wasm.min.js with a
// <script> tag, which sets globalThis.ort. They're listed as
// node_modules/onnxruntime-web/dist/... because Plasmo resolves package paths
// with require.resolve, and ORT's package `exports` hides dist/ from it.
//
// Usage:
//   const gliner = await loadGliner(globalThis.ort, { model, tokenizerJson, tokenizerConfig, wasmPaths })
//   const spans = await gliner.predict(text, ["person", "address", "organization"])

import { Tokenizer } from "@huggingface/tokenizers"
import type * as Ort from "onnxruntime-web"

import { buildInputs, decodeSpans, splitWords, type Span } from "./spans"

// Longest span the model scores, in words (max_width in gliner_config.json).
const MAX_WIDTH = 12

export interface GlinerFiles {
  model: Uint8Array // the .onnx file
  tokenizerJson: object // tokenizer.json
  tokenizerConfig: object // tokenizer_config.json
  wasmPaths: string // folder holding ort-wasm-simd-threaded.mjs/.wasm, chrome.runtime.getURL("node_modules/onnxruntime-web/dist/")
}

export const loadGliner = async (ort: typeof Ort, files: GlinerFiles) => {
  ort.env.wasm.wasmPaths = files.wasmPaths // never ORT's default CDN (remote code is not allowed in MV3)
  ort.env.wasm.numThreads = 1 // threads need cross-origin isolation; see the doc
  const session = await ort.InferenceSession.create(files.model, {
    executionProviders: ["wasm"]
  })
  const tokenizer = new Tokenizer(files.tokenizerJson, files.tokenizerConfig)
  const encodeWord = (word: string) =>
    tokenizer.encode(word, { add_special_tokens: false }).ids
  const clsId = tokenizer.token_to_id("[CLS]")
  const sepId = tokenizer.token_to_id("[SEP]")
  if (clsId === undefined || sepId === undefined) {
    throw new Error("GLiNER: tokenizer has no [CLS] / [SEP] token")
  }

  const int64 = (values: number[], dims: number[]) =>
    new ort.Tensor("int64", BigInt64Array.from(values, BigInt), dims)

  // ponytail: one pass over the whole text. The model was trained on up to
  // 384 tokens; long texts need chunking (GLiNER.js inference_with_chunking).
  const predict = async (
    text: string,
    labels: string[],
    { threshold = 0.5, multiLabel = false } = {}
  ): Promise<Span[]> => {
    const words = splitWords(text)
    if (!words.length || !labels.length) return []
    const { inputIds, wordsMask, spanIdx, numSpans } = buildInputs(
      words, labels, encodeWord, clsId, sepId, MAX_WIDTH
    )
    const tokens = inputIds.length
    const { logits } = await session.run({
      input_ids: int64(inputIds, [1, tokens]),
      attention_mask: int64(Array(tokens).fill(1), [1, tokens]),
      words_mask: int64(wordsMask, [1, tokens]),
      text_lengths: int64([words.length], [1, 1]),
      span_idx: int64(spanIdx, [1, numSpans, 2]),
      span_mask: new ort.Tensor("bool", new Uint8Array(numSpans).fill(1), [1, numSpans])
    })
    return decodeSpans(logits.data as Float32Array, words, labels, MAX_WIDTH, threshold, multiLabel)
  }

  return { predict }
}
