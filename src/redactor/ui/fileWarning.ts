// ROLE: the dialog shown when an attached file contains sensitive data or
// could not be checked. Resolves with the user's choice:
//   "redact"   -> upload a redacted copy (offered only when one can be made)
//   "original" -> upload the file unchanged
//   "cancel"   -> Cancel, Escape, or a click outside
// Styled in ui/styles.ts with the same colour tokens as the footer.

export interface FileReport {
  name: string
  lines: string[] // findings, or the reason the file couldn't be checked
}

export type UploadChoice = "redact" | "original" | "cancel"

const button = (label: string, className: string, onClick: () => void) => {
  const b = document.createElement("button")
  b.type = "button"
  b.className = className
  b.textContent = label
  b.addEventListener("click", onClick)
  return b
}

export const confirmUpload = (
  reports: FileReport[],
  { canRedact = false, title = "Check this file before uploading" } = {}
): Promise<UploadChoice> =>
  new Promise((resolve) => {
    document.querySelector(".vamisec-file-backdrop")?.remove()

    const backdrop = document.createElement("div")
    backdrop.className = "vamisec-file-backdrop"
    const dialog = document.createElement("div")
    dialog.className = "vamisec-file-dialog"
    dialog.setAttribute("role", "alertdialog")
    dialog.setAttribute("aria-modal", "true")
    // Same light/dark choice as the footer (set by ui/theme.ts).
    const theme = document.querySelector(".vamisec-badge-container")?.getAttribute("data-theme")
    if (theme) dialog.setAttribute("data-theme", theme)

    const heading = document.createElement("h2")
    heading.textContent = title
    const intro = document.createElement("p")
    intro.textContent = canRedact
      ? "VamiGuard found sensitive data. It can send a copy with the values replaced by placeholders."
      : "VamiGuard found sensitive data, or could not check the file."
    // A div, not <pre>: sites style <pre> (ChatGPT made it monospace).
    const details = document.createElement("div")
    details.className = "vamisec-file-details"
    details.textContent = reports
      .map((r) => `${r.name}\n${r.lines.map((l) => `  • ${l}`).join("\n")}`)
      .join("\n\n")

    const close = (choice: UploadChoice) => {
      backdrop.remove()
      document.removeEventListener("keydown", onKey, true)
      resolve(choice)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close("cancel")
    }

    // The highlighted button is the safest real choice: the redacted copy
    // when it exists, otherwise cancelling. It also gets the focus.
    const secondary = "vamisec-action-btn vamisec-secondary"
    const cancel = button("Cancel upload", canRedact ? secondary : "vamisec-action-btn", () => close("cancel"))
    const anyway = button("Upload anyway", secondary, () => close("original"))
    const redact = button("Upload redacted copy", "vamisec-action-btn", () => close("redact"))

    const actions = document.createElement("div")
    actions.className = "vamisec-file-actions"
    actions.append(...(canRedact ? [cancel, anyway, redact] : [anyway, cancel]))

    dialog.append(heading, intro, details, actions)
    backdrop.appendChild(dialog)
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close("cancel")
    })
    document.addEventListener("keydown", onKey, true)
    document.body.appendChild(backdrop)
    ;(canRedact ? redact : cancel).focus()
  })
