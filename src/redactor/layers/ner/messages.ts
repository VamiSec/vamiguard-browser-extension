// ROLE: the messages that carry a text from the content script to GLiNER in
// the hidden offscreen page (relayed by background.ts) and its spans back.
// Same path as the PDFs (files/pdfMessages.ts). The content script imports
// this file, so it must NOT import the model (gliner/model.ts) or ORT.

import type { PlaceholderType } from "../../config"
import type { Span } from "./gliner/spans"

export const NER_REQUEST = "vamiguard:ner" // content script -> background
export const NER_OFFSCREEN = "vamiguard:offscreen-ner" // background -> offscreen page
export const NER_PREPARE = "vamiguard:offscreen-ner-prepare" // background -> offscreen: start the download

// What GLiNER is asked to find, and the placeholder type of each.
export const NER_LABELS: Record<string, PlaceholderType> = {
  person: "PERSON",
  address: "ADDRESS",
  organization: "ORGANIZATION"
}

// `spans`: the model ran on this text.
// `status`: it did not - still downloading / loading, failed, or a newer text
// replaced this one in the queue ("stale"). While downloading, `loaded` and
// `total` are the bytes of the model file received so far and in all, and
// `speed` the bytes per second.
export type NerReply =
  | { spans: Span[] }
  | {
      status: "downloading" | "loading" | "failed" | "stale"
      detail?: string
      loaded?: number
      total?: number
      speed?: number
    }
