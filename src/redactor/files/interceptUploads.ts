// ROLE: catch files before the AI site receives them, scan them, and let the
// upload continue only if they are clean or the user chooses to send them
// (unchanged, or as a redacted copy).
//
// Files arrive three ways: the hidden <input type="file"> (attach button),
// drag-and-drop, and pasting a file. We listen on `window` in the CAPTURE
// phase, which runs before the site's own handlers, stop the event, scan, and
// then re-send a copy of the event ("replay") with the files to upload.
//
// ponytail: replaying a synthetic event works on sites that don't check
// event.isTrusted; must be tested by hand on every supported site.

import { mappingByPlaceholder, prefs } from "../state"
import { confirmUpload, type FileReport } from "../ui/fileWarning"
import { updateRedactionList } from "../ui/mappingsPanel"
import { isScannable } from "./extractText"
import { canRedact, redactFile } from "./redactFile"
import { scanFile } from "./scanFile"

// Events we dispatched ourselves: let them through untouched.
const replayed = new WeakSet<Event>()

const replay = (target: EventTarget | null, event: Event) => {
  replayed.add(event)
  target?.dispatchEvent(event)
}

// The files worth scanning (images, audio and video are not).
const toCheck = (files: FileList | null | undefined): File[] =>
  prefs.redactorEnabled && prefs.scanFilesEnabled && files
    ? [...files].filter(isScannable)
    : []

// What the dialog says about one file, or null if it is clean.
const reportOf = async (file: File) => {
  const result = await scanFile(file)
  if (result.kind === "clean") return null
  return result.kind === "found"
    ? { found: true, report: { name: file.name, lines: result.findings } }
    : { found: false, report: { name: file.name, lines: [`Not checked: ${result.reason}`] } }
}

// Scans the files and asks the user when needed. Resolves with what to upload
// in place of each file (a Map: original -> redacted copy; an empty Map means
// "the originals"), or null to cancel. If a redacted copy still contains
// something detectable, the user is asked again: nothing leaks silently.
export const chooseUploads = async (
  files: File[],
  {
    confirm = confirmUpload,
    // The new placeholders belong in the Mappings panel, like the prompt's.
    onRedacted = () => updateRedactionList([...mappingByPlaceholder.keys()])
  } = {}
): Promise<Map<File, File> | null> => {
  const reports: FileReport[] = []
  const redactable: File[] = []
  for (const file of files) {
    const scanned = await reportOf(file)
    if (!scanned) continue
    reports.push(scanned.report)
    if (scanned.found && canRedact(file)) redactable.push(file)
  }
  if (!reports.length) return new Map()

  const choice = await confirm(reports, { canRedact: redactable.length > 0 })
  if (choice === "cancel") return null
  if (choice === "original") return new Map()

  const copies = new Map<File, File>()
  const leftovers: FileReport[] = []
  for (const file of redactable) {
    const copy = await redactFile(file)
    if (!copy) {
      leftovers.push({ name: file.name, lines: ["Could not make a redacted copy: the original would be sent"] })
      continue
    }
    copies.set(file, copy)
    const left = await reportOf(copy)
    if (left) leftovers.push({ ...left.report, lines: left.report.lines.map((l) => `Still found: ${l}`) })
  }
  onRedacted()

  if (leftovers.length) {
    const again = await confirm(leftovers, { title: "The redacted copy may not be clean" })
    if (again !== "original") return null
  }
  return copies
}

// A DataTransfer holding `files` (plus the text of `source`, for pastes).
const transferOf = (files: File[], source?: DataTransfer) => {
  const dt = new DataTransfer()
  for (const file of files) dt.items.add(file)
  for (const type of source?.types ?? []) {
    if (type !== "Files") dt.setData(type, source!.getData(type))
  }
  return dt
}

// Every file, with the redacted copies swapped in (unscanned images included).
const swapIn = (all: File[], copies: Map<File, File>) => all.map((f) => copies.get(f) ?? f)

// ─── The attach button: <input type="file"> ──────────────────────────────────

// One choice of files fires "input" then "change": scan it once.
const verdicts = new WeakMap<FileList, Promise<Map<File, File> | null>>()
// The FileList we put in the input in place of the user's (redacted copies).
const swapped = new WeakMap<FileList, FileList>()

const onFileInput = (event: Event) => {
  const input = event.target
  if (replayed.has(event) || !(input instanceof HTMLInputElement) || input.type !== "file") return
  const files = input.files
  const checked = toCheck(files)
  if (!files || !checked.length) return
  event.stopImmediatePropagation()

  let verdict = verdicts.get(files)
  if (!verdict) verdicts.set(files, (verdict = chooseUploads(checked)))
  verdict.then((copies) => {
    // Cleared, or other files chosen since: leave it alone.
    if (input.files !== files && input.files !== swapped.get(files)) return
    if (!copies) {
      input.value = "" // so the site can't pick the files up later
      return
    }
    if (copies.size && input.files === files) {
      const list = transferOf(swapIn([...files], copies)).files
      input.files = list
      swapped.set(files, list)
    }
    replay(input, new Event(event.type, { bubbles: true }))
  })
}

// ─── Drag-and-drop ───────────────────────────────────────────────────────────

const onDrop = (event: DragEvent) => {
  if (replayed.has(event) || !event.dataTransfer) return
  const checked = toCheck(event.dataTransfer.files)
  if (!checked.length) return
  event.preventDefault() // also stops the browser from opening the file
  event.stopImmediatePropagation()

  // Copy now: the DataTransfer is emptied once this handler returns.
  const all = [...event.dataTransfer.files]
  const { target, clientX, clientY } = event
  chooseUploads(checked).then((copies) => {
    if (!copies) return
    const dataTransfer = transferOf(swapIn(all, copies))
    replay(target, new DragEvent("drop", { bubbles: true, cancelable: true, clientX, clientY, dataTransfer }))
  })
}

// ─── Pasting a file ──────────────────────────────────────────────────────────

const onPaste = (event: ClipboardEvent) => {
  if (replayed.has(event) || !event.clipboardData) return
  const checked = toCheck(event.clipboardData.files)
  if (!checked.length) return
  event.preventDefault()
  event.stopImmediatePropagation()

  const all = [...event.clipboardData.files]
  const text = transferOf([], event.clipboardData) // the pasted text, if any
  const { target } = event
  chooseUploads(checked).then((copies) => {
    if (!copies) return
    const clipboardData = transferOf(swapIn(all, copies), text)
    replay(target, new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }))
  })
}

export const interceptUploads = () => {
  window.addEventListener("input", onFileInput, true)
  window.addEventListener("change", onFileInput, true)
  window.addEventListener("drop", onDrop, true)
  window.addEventListener("paste", onPaste, true)
}
