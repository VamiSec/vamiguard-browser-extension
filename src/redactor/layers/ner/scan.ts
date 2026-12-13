// ROLE: Layer 2 - finds names, addresses and organisations the rules miss.
//
// GLiNER runs in the hidden offscreen page (layers/ner/offscreen.ts): this
// file sends it the text (relayed by background.ts) and turns its answer into
// Findings. It reads the ORIGINAL text, gets the findings of Layer 1, and
// returns them plus its own. It never changes the text and never creates
// placeholders.
//
// Model not ready yet (downloading, loading, failed): Layer 1's findings come
// back alone, silently, and `nerStatus` says why (the monitor uses it to look
// again once the model is ready).

import { PLACEHOLDER_REGEX, type PlaceholderType } from "../../config"
import type { Finding } from "../finding"
import type { Span } from "./gliner/spans"
import { NER_LABELS, NER_REQUEST, type NerReply } from "./messages"

// The placeholder types only Layer 2 gives.
export const NER_TYPES: readonly PlaceholderType[] = Object.values(NER_LABELS)

// null = the last scan used the model. Otherwise: why it didn't.
export let nerStatus: "downloading" | "loading" | "failed" | null = null
// false until the model answered once (with spans or a status), so the
// footer's model chip can tell "ready" from "not asked yet".
export let nerAsked = false
// While downloading: bytes of the model received so far, in all, per second.
export let nerProgress = { loaded: 0, total: 0, speed: 0 }

// GLiNER spans -> Findings. multiLabel gives one span per (value, type): they
// are grouped back into one Finding per value, every type best score first.
// Spans touching a placeholder (<PERSON_1>...) are dropped: already hidden.
export const toFindings = (text: string, spans: Span[]): Finding[] => {
  const placeholders = [...text.matchAll(new RegExp(PLACEHOLDER_REGEX.source, "g"))].map(
    (m) => [m.index, m.index + m[0].length]
  )
  const byValue = new Map<string, Finding>()
  for (const s of spans) {
    const type = NER_LABELS[s.label]
    if (!type || placeholders.some(([a, b]) => s.start < b && a < s.end)) continue
    const key = `${s.start}:${s.end}`
    const finding = byValue.get(key) ?? {
      start: s.start,
      end: s.end,
      value: text.slice(s.start, s.end),
      layer: 2 as const,
      types: []
    }
    finding.types.push({ type, score: s.score })
    byValue.set(key, finding)
  }
  return [...byValue.values()]
    .map((f) => ({ ...f, types: f.types.sort((a, b) => b.score - a.score) }))
    .sort((a, b) => a.start - b.start)
}

type NotReady = Extract<NerReply, { status: string }>

// The live scan and the Redact button often ask about the same text: the
// second one gets the answer at once instead of another ~2 s run.
let last: { text: string; findings: Finding[] } | null = null

// A letter or digit right before/after a value means it's part of another word.
const WORD_CHAR = /[\p{L}\p{N}]/u

// No model call: the last answer's values found again, as whole words, in
// `text`. Lets the footer redraw at once (e.g. right after Redact, when the
// names are gone) while the model looks at the new text.
export const scanFromLast = (text: string, findings: Finding[]): Finding[] => {
  const again: Finding[] = []
  for (const f of last?.findings ?? []) {
    for (let i = text.indexOf(f.value); i !== -1; i = text.indexOf(f.value, i + 1)) {
      const end = i + f.value.length
      if (WORD_CHAR.test(text[i - 1] ?? "") || WORD_CHAR.test(text[end] ?? "")) continue
      again.push({ ...f, start: i, end })
    }
  }
  return [...findings, ...again]
}

export const scan = async (
  text: string,
  findings: Finding[]
): Promise<Finding[]> => {
  if (last?.text === text) return [...findings, ...last.findings]
  let reply: NerReply
  try {
    reply = await chrome.runtime.sendMessage({ type: NER_REQUEST, text })
  } catch (error) {
    reply = { status: "failed", detail: `${error?.message ?? error}` }
  }
  if (reply && "spans" in reply) {
    nerAsked = true
    nerStatus = null
    last = { text, findings: toFindings(text, reply.spans) }
    return [...findings, ...last.findings]
  }
  const { status, detail, loaded, total, speed } = (reply ?? { status: "failed", detail: "no reply" }) as NotReady
  if (status === "downloading" && total) nerProgress = { loaded: loaded ?? 0, total, speed: speed ?? 0 }
  if (status !== "stale") {
    nerStatus = status // stale: a newer scan will tell
    nerAsked = true
  }
  if (status === "failed") console.log("[VamiGuard] Layer 2 unavailable:", detail)
  return findings
}
