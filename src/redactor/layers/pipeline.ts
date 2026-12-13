// ROLE: runs the layers in order and returns what Layer 3 decided.
//
//   Regex only:       Layer 1 (rules)              -> Layer 3 (decision)
//   Enhanced privacy: Layer 1 (rules) -> 2 (ner)   -> Layer 3 (decision)
//
// It changes nothing: the footer counts the result, and the Redact button
// hands it to replaceFindings() (decision/decide.ts). See docs/layers-plan.md.
//
// Layer 2 is the model chosen in the footer's model menu (ner/models.ts):
// GLiNER.

import { notSensitive, prefs } from "../state"
import { decide, type DecidedFinding } from "./decision/decide"
import { findNerModel } from "./ner/models"
import { scan as scanRules } from "./rules/scan"

// `async` because Layer 2 (the model) is.
export const runPipeline = async (
  text: string,
  mode = prefs.protectionMode
): Promise<DecidedFinding[]> => {
  let findings = scanRules(text)
  if (mode === "enhanced") findings = await findNerModel(prefs.nerModel).scan(text, findings)
  return decide(findings, notSensitive)
}

// Same, without waiting for the model: Layer 2 reuses its last answer
// (ner/scan.ts scanFromLast). For drawing at once; never for Redact.
export const runPipelineNow = (
  text: string,
  mode = prefs.protectionMode
): DecidedFinding[] => {
  let findings = scanRules(text)
  if (mode === "enhanced") findings = findNerModel(prefs.nerModel).scanNow(text, findings)
  return decide(findings, notSensitive)
}
