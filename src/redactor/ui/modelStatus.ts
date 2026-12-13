// ROLE: the model chip in the footer - which Layer 2 model, is it there? -
// and the small menu it opens to choose the model.
//
//   ⚪ GLiNER               not asked yet (nothing typed)
//   ⬇️ Downloading model… 12% · 57/472 MB · 8.4 MB/s   first time only
//   ⏳ Loading model…       loading it into memory (~6 s)
//   🟢 Model ready          Layer 2 is working
//   ⚠️ Model error          the model could not start (see the console)
//
// GLiNER runs in the extension's offscreen page (layers/ner/offscreen.ts);
// its state is what the last scan was told (layers/ner/scan.ts `nerStatus`).
// While it downloads or loads, the monitor scans again every 3 s, and every
// scan redraws this chip, so there is nothing to poll here.
//
// Hover: which model and its state. Click:
// the menu, one line per model in layers/ner/models.ts; the choice is saved in
// the settings (`nerModel`). Shown only in Enhanced mode.

import { NER_MODELS, findNerModel, type NerModelId } from "../layers/ner/models"
import { nerAsked, nerProgress, nerStatus } from "../layers/ner/scan"
import { settingsStore } from "../../shared/storage"
import { prefs, ui } from "../state"

type ChipState = "idle" | "downloading" | "loading" | "ready" | "error"

const gliNerState = (): ChipState =>
  !nerAsked
    ? "idle"
    : nerStatus === "failed"
      ? "error"
      : (nerStatus ?? "ready")

const LABELS: Record<ChipState, string> = {
  idle: "GLiNER",
  downloading: "Downloading model…",
  loading: "Loading model…",
  ready: "Model ready",
  error: "Model error"
}

const TITLES: Record<ChipState, string> = {
  idle: "Checks names, addresses and organisations once you type.",
  downloading: "Downloading the model (472 MB), only the first time. Until then, Regex only.",
  loading: "The model is starting. Until then, Regex only.",
  ready: "Checks names, addresses and organisations.",
  error: "The model could not start: Regex only for now (details in the console)."
}

const MB = 1024 * 1024

// "Downloading model… 12% · 57/472 MB · 8.4 MB/s" once the first bytes are
// counted (the speed after the first second).
const label = (state: ChipState) => {
  const { loaded, total, speed } = nerProgress
  if (state !== "downloading" || !total) return LABELS[state]
  const percent = Math.min(100, Math.floor((loaded / total) * 100))
  const size = `${Math.round(loaded / MB)}/${Math.round(total / MB)} MB`
  const rate = speed ? ` · ${(speed / MB).toFixed(1)} MB/s` : ""
  return `${LABELS.downloading} ${percent}% · ${size}${rate}`
}

const CLICK_HINT = "\nClick to choose the model."

// ─── The chip ────────────────────────────────────────────────────────────────

// Draws the chip in the footer for the chosen model and its last known state.
export const renderModelChip = () => {
  const chip = ui.monitorFooter?.model
  if (!chip) return
  const model = findNerModel(prefs.nerModel)
  chip.hidden = prefs.protectionMode !== "enhanced"
  if (chip.hidden) return
  const state = gliNerState()
  chip.dataset.state = state
  chip.setAttribute("aria-expanded", String(Boolean(ui.modelMenu && !ui.modelMenu.hidden)))
  chip.replaceChildren(label(state), el("span", "vamisec-model-caret", "▾"))
  chip.title = `${model.name} · ${model.detail}\n${TITLES[state]}` + CLICK_HINT
  renderMenu()
}

export const startModelStatus = () => renderModelChip()

export const stopModelStatus = () => closeModelMenu()

// ─── The menu ────────────────────────────────────────────────────────────────

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
) => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

// Live line under the real model in the menu: "● Model ready".
const liveLine = (id: NerModelId) => {
  const model = findNerModel(id)
  if (!model.isModel || prefs.nerModel !== id) return null
  const state = gliNerState()
  const line = el("span", "vamisec-model-live", label(state))
  line.dataset.state = state
  return line
}

// Uses this model from now on: saved in the settings, then a new scan.
const chooseModel = (id: NerModelId) => {
  closeModelMenu()
  if (prefs.nerModel === id) return
  prefs.nerModel = id // right away; the settings listener confirms it
  renderModelChip()
  ui.reviewChanged()
  settingsStore.get().then((s) => settingsStore.set({ ...s, nerModel: id })).catch(() => {})
}

const renderMenu = () => {
  const menu = ui.modelMenu
  if (!menu || menu.hidden) return
  const items = NER_MODELS.map((m) => {
    const item = el("button", "vamisec-model-item")
    item.type = "button"
    item.setAttribute("role", "menuitemradio")
    item.setAttribute("aria-checked", String(prefs.nerModel === m.id))
    const text = el("span", "vamisec-model-text")
    text.append(el("span", "vamisec-model-name", m.name), el("span", "vamisec-model-detail", m.detail))
    const live = liveLine(m.id)
    if (live) text.append(live)
    item.append(el("span", "vamisec-model-radio"), text)
    item.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      chooseModel(m.id)
    })
    return item
  })
  menu.replaceChildren(el("div", "vamisec-model-title", "Layer 2 model"), ...items)
}

// Above the chip, right-aligned with it.
const placeMenu = () => {
  const menu = ui.modelMenu
  const chip = ui.monitorFooter?.model
  if (!menu || !chip || menu.hidden) return
  const r = chip.getBoundingClientRect()
  const theme = ui.monitorFooter?.root.getAttribute("data-theme")
  if (theme) menu.setAttribute("data-theme", theme)
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.right - menu.offsetWidth))}px`
  menu.style.top = `${Math.max(8, r.top - menu.offsetHeight - 8)}px`
}

const onOutside = (e: Event) => {
  const target = e.target as Node
  if (ui.modelMenu?.contains(target) || ui.monitorFooter?.model.contains(target)) return
  closeModelMenu()
}
const onKey = (e: KeyboardEvent) => {
  if (e.key !== "Escape") return
  closeModelMenu()
  ui.monitorFooter?.model.focus()
}

export const closeModelMenu = () => {
  if (!ui.modelMenu || ui.modelMenu.hidden) return
  ui.modelMenu.hidden = true
  document.removeEventListener("mousedown", onOutside, true)
  document.removeEventListener("keydown", onKey, true)
  renderModelChip()
}

// The footer's model chip was clicked: open or close the menu.
export const toggleModelMenu = () => {
  if (ui.modelMenu && !ui.modelMenu.hidden) return closeModelMenu()
  if (!ui.modelMenu || !document.body.contains(ui.modelMenu)) {
    ui.modelMenu = el("div", "vamisec-model-menu")
    ui.modelMenu.setAttribute("role", "menu")
    ui.modelMenu.setAttribute("aria-label", "Layer 2 model")
    document.body.appendChild(ui.modelMenu)
  }
  ui.modelMenu.hidden = false
  renderMenu()
  placeMenu()
  renderModelChip()
  document.addEventListener("mousedown", onOutside, true)
  document.addEventListener("keydown", onKey, true)
  ;(ui.modelMenu.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus()
}
