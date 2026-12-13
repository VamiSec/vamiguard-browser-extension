// ROLE: the ONE place where all mutable state lives.
//
// It is kept in plain objects so every module can read and write it. (ES
// modules can't reassign an imported `let`, but they can mutate an imported
// object.) Three groups:
//   - placeholder maps + counters  (what <EMAIL_1> stands for)
//   - `prefs`  = the user's settings, mirrored from the popup
//   - `ui`     = live references to elements we created or watch
//
// Rule: don't add module-level `let` variables elsewhere - put them here.

import { PLACEHOLDER_TYPES, type PlaceholderType } from "./config"
import type { CustomRule } from "../shared/types"
import type { Country } from "./layers/rules/national/types"
import type { NerModelId } from "./layers/ner/models"
import type { FooterParts } from "./ui/footer"
import type { PlaceholderChips } from "./ui/highlights"

// ─── Placeholder bookkeeping ─────────────────────────────────────────────────

export const mappingByPlaceholder = new Map<string, string>() // "<EMAIL_1>" -> "bob@x.com"
export const mappingByOriginal = new Map<string, string>() // "bob@x.com"  -> "<EMAIL_1>"

// Next number to hand out per type: EMAIL 2 means the next one is <EMAIL_3>.
// One entry per placeholder type, all starting at 0.
export const counters = Object.fromEntries(
  PLACEHOLDER_TYPES.map((type) => [type, 0])
) as Record<PlaceholderType, number>

// Placeholders the user restored by hand; their numbers get reused first.
export const freedPlaceholders: Set<string> = new Set()

// Human in the loop: placeholders of values Layer 3 hid without being sure
// (e.g. <ADDRESS_1>). The footer and the Mappings panel ask the user to check them.
export const reviewPlaceholders: Set<string> = new Set()

// Values the user said are NOT sensitive ("Show it" on the card). Layer 3
// drops them for this tab: not counted, not hidden, not asked about again.
export const notSensitive: Set<string> = new Set()

// Values the user hid by hand (select text -> Hide). Layer 1 finds them first,
// as CUSTOM, so a later Redact keeps them hidden (for this tab).
export const handHidden: Set<string> = new Set()

// ─── User preferences (mirrors chrome.storage "settings") ────────────────────

export const prefs = {
  redactorEnabled: true, // master switch
  redactEmailsEnabled: true,
  redactPhonesEnabled: true,
  redactCreditCardsEnabled: true,
  redactPasswordsEnabled: true,
  redactTokensEnabled: true,
  redactCustomPatternsEnabled: true,
  redactSsnEnabled: true,
  redactIpv4Enabled: true,
  redactPassportEnabled: true,
  redactHighEntropyEnabled: true,
  scanFilesEnabled: true, // scan attached files before upload (files/)
  // "regex" = Layer 1 then 3. "enhanced" = Layer 1, 2 then 3 (see layers/pipeline.ts).
  // Set from the popup ("Detection"); Regex only until settings load, and by
  // default: Enhanced downloads a 472 MB model, so the user opts in.
  protectionMode: "regex" as "regex" | "enhanced",
  // Which Layer 2 model runs in Enhanced mode (layers/ner/models.ts). Chosen
  // from the footer's model chip; GLiNER until settings load.
  nerModel: "gliner" as NerModelId,
  // Countries whose national pack runs, in the user's order (first wins a
  // tie). IBAN always runs. Set from the popup (settings.ts); all of them
  // until settings load.
  nationalCountries: [
    "FR", "DE", "US", "TN", "MA", "SA", "AE", "KW", "QA", "BH", "OM", "EG", "DZ", "LY", "MR"
  ] as Country[],
  customRules: [] as CustomRule[], // the user's own rules (exact text or regex)
  customRegexes: [] as RegExp[] // enabled rules above, compiled (see layers/rules/customPatterns.ts)
}

// ─── Live DOM / UI references ────────────────────────────────────────────────

export const ui = {
  assistantObserver: null as MutationObserver | null,
  lastPromptEl: null as HTMLElement | null, // last prompt box the user focused
  lastRedaction: null as {
    original: string
    redacted: string
    promptEl: HTMLElement
  } | null,

  // What we draw around the prompt box: the state border (teal / yellow), the
  // footer under it, and the gray badges behind placeholders
  monitoredPromptEl: null as HTMLElement | null,
  scanId: 0, // the latest live scan; an older one that finishes late is ignored
  // "Is this sensitive?" card (ui/reviewCard.ts) - the human in the loop
  reviewCard: null as HTMLDivElement | null,
  reviewCardOpen: false, // opens after Redact, the user can close it
  reviewChanged: (() => {}) as () => void, // re-scan after Keep hidden / Show it
  mappingsNoticeTimer: null as number | null, // hides the "saved in Mappings" bubble
  selectBubble: null as HTMLDivElement | null, // "Hide" / "Restore" over a selection (ui/selectionHide.ts)
  selectBubbleOn: false, // its listeners are attached
  // Where the detected values still readable in the prompt are (ui/highlights.ts),
  // so a selection can tell whether it touches one.
  sensitiveRanges: [] as { range: Range; type: string; value: string; sure: boolean }[],
  modelMenu: null as HTMLDivElement | null, // the menu the footer's model chip opens (ui/modelStatus.ts)
  modeNoticeClosed: false, // the user kept Enhanced values hidden after switching to Regex only
  monitorOverlay: null as HTMLDivElement | null,
  monitorBadge: null as HTMLElement | null, // the footer's status text
  monitorFooter: null as FooterParts | null, // the footer under the prompt box
  monitorContainer: null as HTMLElement | null,
  placeholderGuardOff: null as (() => void) | null, // stops the placeholder guard
  placeholderChips: null as PlaceholderChips | null, // gray badges behind placeholders
  updateLoop: null as number | null,
  mappingsRevealed: false, // Mappings panel: original values shown (true) or masked
  mappingsClosedGroups: new Set<string>(), // Mappings panel: types the user collapsed (all open by default)
  chatRevealed: false // footer "Real values" switch: placeholders in the chat shown as real values
}
