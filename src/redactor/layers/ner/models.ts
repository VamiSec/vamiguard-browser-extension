// ROLE: the Layer 2 models the user can choose from (footer model menu).
//
// To add a model: write its scan function (the text and Layer 1's findings in,
// the findings plus its own out), then add one entry below and its id to
// NerModelId. The footer menu lists it by itself.

import type { Finding } from "../finding"
import { scan as scanGliner, scanFromLast } from "./scan"

export type NerModelId = "gliner"

export interface NerModel {
  id: NerModelId
  name: string // shown in the footer menu
  detail: string // second line in the menu
  // true = a real model that downloads and loads (GLiNER in the offscreen
  // page): the footer shows its state (downloading / loading / ready).
  isModel: boolean
  scan: (text: string, findings: Finding[]) => Promise<Finding[]>
  // Same, without waiting (layers/pipeline.ts runPipelineNow): draw at once.
  scanNow: (text: string, findings: Finding[]) => Finding[]
}

export const NER_MODELS: NerModel[] = [
  {
    id: "gliner",
    name: "GLiNER multi PII",
    detail: "runs in your browser · 472 MB, downloaded once",
    isModel: true,
    scan: scanGliner,
    scanNow: scanFromLast
  }
]

export const DEFAULT_NER_MODEL: NerModelId = "gliner"

export const findNerModel = (id: string | undefined) =>
  NER_MODELS.find((m) => m.id === id) ?? NER_MODELS.find((m) => m.id === DEFAULT_NER_MODEL)!
