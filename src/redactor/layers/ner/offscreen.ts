// ROLE: GLiNER inside the hidden offscreen page (src/tabs/offscreen.tsx).
//
//   prepareModel()   downloads the model once (kept in the Cache API), loads
//                    ORT and GLiNER once. Safe to call many times.
//   askModel(text)   runs GLiNER on the text, or says why it can't yet.
//
// Only one text runs at a time. While it runs, only the NEWEST text waits:
// an older waiting text is answered "stale" (the user typed since), so a fast
// typist never builds a queue of 2 s scans.

import type * as Ort from "onnxruntime-web"

import { loadGliner } from "./gliner/model"
import type { Span } from "./gliner/spans"
import { NER_LABELS, type NerReply } from "./messages"

// Pinned to one revision of the model repo, so the file can't change under us.
const MODEL_URL =
  "https://huggingface.co/onnx-community/gliner_multi_pii-v1/resolve/2e0397a7e8a250d76c37122232b3cbde42c8d629/"
const MODEL_FILE = "onnx/model_q4f16.onnx" // 472 MB, see docs/gliner-runtime-choice.md
const CACHE = "vamiguard-gliner-v1"
const ORT_DIR = "node_modules/onnxruntime-web/dist/" // copied unchanged, see gliner/model.ts
const THRESHOLD = 0.5
const MODEL_BYTES = 472 * 1024 * 1024 // used only if the server sends no size

// The model file's download, for the footer's chip: bytes received so far, in
// all, and the speed (bytes per second over the last second or so).
const progress = { loaded: 0, total: 0, speed: 0 }

// Reads the whole body while counting its bytes into `progress`.
const countBytes = async (response: Response) => {
  progress.total = Number(response.headers.get("content-length")) || MODEL_BYTES
  if (!response.body) return response
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let mark = { time: performance.now(), loaded: 0 }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    progress.loaded += value.length
    const now = performance.now()
    if (now - mark.time >= 1000) {
      progress.speed = ((progress.loaded - mark.loaded) * 1000) / (now - mark.time)
      mark = { time: now, loaded: progress.loaded }
    }
  }
  return new Response(new Blob(chunks), { headers: response.headers })
}

// From the cache, or downloaded once and kept. The extension's own origin
// owns this cache: websites can't read or evict it. If the cache itself
// fails (seen with Chrome profiles on very long Windows paths), the download
// is still used, just not kept. `track`: count its bytes into `progress`.
const cachedFetch = async (url: string, track = false) => {
  const cache = await caches.open(CACHE).catch(() => null)
  const hit = await cache?.match(url).catch(() => undefined)
  if (hit) return hit
  // no-store: we keep our own copy; Chrome's HTTP cache would keep a second one.
  let response = await fetch(url, { cache: "no-store" })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  if (track) response = await countBytes(response)
  if (!cache) return response
  try {
    await cache.put(url, response.clone())
  } catch (error) {
    console.log("[VamiGuard] GLiNER file not cached, used anyway:", url, error)
  }
  return response
}

const isCached = () =>
  caches
    .open(CACHE)
    .then((cache) => cache.match(MODEL_URL + MODEL_FILE))
    .then(Boolean, () => false)

// ort.wasm.min.js is a classic script: it sets globalThis.ort.
const loadOrt = () =>
  new Promise<typeof Ort>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = chrome.runtime.getURL(ORT_DIR + "ort.wasm.min.js")
    script.onload = () => {
      const ort = (globalThis as { ort?: typeof Ort }).ort
      ort ? resolve(ort) : reject(new Error("ONNX Runtime did not load"))
    }
    script.onerror = () => reject(new Error("ONNX Runtime could not be loaded"))
    document.head.appendChild(script)
  })

type Gliner = Awaited<ReturnType<typeof loadGliner>>

let status: "downloading" | "loading" | "failed" = "loading"
let failure = ""
let gliner: Promise<Gliner> | null = null
let ready: Gliner | null = null

export const prepareModel = () => {
  if (gliner) return gliner
  gliner = (async () => {
    status = (await isCached()) ? "loading" : "downloading"
    const [model, tokenizerJson, tokenizerConfig] = await Promise.all([
      cachedFetch(MODEL_URL + MODEL_FILE, true).then((r) => r.arrayBuffer()),
      cachedFetch(MODEL_URL + "tokenizer.json").then((r) => r.json()),
      cachedFetch(MODEL_URL + "tokenizer_config.json").then((r) => r.json())
    ])
    status = "loading"
    return loadGliner(await loadOrt(), {
      model: new Uint8Array(model),
      tokenizerJson,
      tokenizerConfig,
      wasmPaths: chrome.runtime.getURL(ORT_DIR)
    })
  })()
  // ponytail: a failure stays until the offscreen page reloads (browser
  // restart); retry on a timer if failed downloads turn out to be common.
  gliner.then(
    (g) => (ready = g),
    (error) => {
      // Visible in chrome://extensions > VamiGuard > "offscreen.html" (inspect).
      console.log("[VamiGuard] GLiNER could not be loaded:", error)
      status = "failed"
      failure = `${error?.message ?? error}`
    }
  )
  return gliner
}

// One at a time; only the newest waiting job survives.
export const latestWins = <T, R>(run: (job: T) => Promise<R>, stale: R) => {
  let busy = false
  let waiting: { job: T; reply: (r: R) => void } | null = null
  const drain = async () => {
    busy = true
    while (waiting) {
      const { job, reply } = waiting
      waiting = null
      reply(await run(job))
    }
    busy = false
  }
  return (job: T, reply: (r: R) => void) => {
    waiting?.reply(stale)
    waiting = { job, reply }
    if (!busy) void drain()
  }
}

const LABELS = Object.keys(NER_LABELS)

const runModel = async (text: string): Promise<NerReply> => {
  try {
    const spans: Span[] = await ready!.predict(text, LABELS, {
      threshold: THRESHOLD,
      multiLabel: true // Layer 3 wants every type of a value, with its score
    })
    return { spans }
  } catch (error) {
    console.log("[VamiGuard] GLiNER failed on a text:", error)
    return { status: "failed", detail: `${error?.message ?? error}` }
  }
}

const queue = latestWins(runModel, { status: "stale" } as NerReply)

// Not ready yet: answers at once with the reason, so the tab never waits on a
// download (it falls back to regex results and asks again later).
export const askModel = (text: string, reply: (r: NerReply) => void) => {
  void prepareModel()
  if (ready) return queue(text, reply)
  reply(
    status === "failed"
      ? { status, detail: failure }
      : status === "downloading"
        ? { status, ...progress }
        : { status }
  )
}
