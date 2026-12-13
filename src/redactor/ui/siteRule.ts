// ROLE: the company's AI site rules (managed mode). On page load:
//   allow -> nothing
//   warn  -> a notice the employee reads once per page, then continues
//   block -> a message over the page that can't be closed; the prompt box is
//            unusable and the redactor doesn't start
// A site the policy doesn't list follows its "otherAiSites" rule.
// Styled with the file dialog's classes (ui/styles.ts).

import { managedStore } from "../../shared/policy"
import type { ManagedState, SiteRule } from "../../shared/types"

const SITE_NAMES: Record<string, string> = {
  "chatgpt.com": "ChatGPT",
  "claude.ai": "Claude",
  "gemini.google.com": "Gemini",
  "grok.com": "Grok",
  "chat.deepseek.com": "DeepSeek"
}

const matches = (host: string, domain: string) => host === domain || host.endsWith("." + domain)

export const siteRuleFor = (managed: ManagedState | null, host: string): { rule: SiteRule; name: string } => {
  const policy = managed?.policy
  if (!policy) return { rule: "allow", name: host }
  const listed = policy.aiSites?.find((s) => matches(host, s.domain))
  const known = Object.keys(SITE_NAMES).find((d) => matches(host, d))
  return {
    rule: listed?.rule ?? policy.otherAiSites ?? "allow",
    name: listed?.name || (known ? SITE_NAMES[known] : host.includes("copilot") || host.includes("cloud.microsoft") ? "Copilot" : host)
  }
}

const show = (title: string, text: string, actions: HTMLElement[]) => {
  const backdrop = document.createElement("div")
  backdrop.className = "vamisec-file-backdrop"
  const dialog = document.createElement("div")
  dialog.className = "vamisec-file-dialog"
  dialog.setAttribute("role", "alertdialog")
  dialog.setAttribute("aria-modal", "true")
  dialog.setAttribute("data-vamisec-themed", "")
  dialog.setAttribute("data-theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
  const heading = document.createElement("h2")
  heading.textContent = title
  const body = document.createElement("p")
  body.textContent = text
  const row = document.createElement("div")
  row.className = "vamisec-file-actions"
  row.append(...actions)
  dialog.append(heading, body, row)
  backdrop.appendChild(dialog)
  document.body.appendChild(backdrop)
  ;(actions[actions.length - 1] ?? dialog).focus?.()
  return backdrop
}

const button = (label: string, secondary: boolean, onClick: () => void) => {
  const b = document.createElement("button")
  b.type = "button"
  b.className = secondary ? "vamisec-action-btn vamisec-secondary" : "vamisec-action-btn"
  b.textContent = label
  b.addEventListener("click", onClick)
  return b
}

// Blocked: nothing typed, pasted or dropped reaches the page.
const blockInput = () => {
  const stop = (e: Event) => {
    if ((e.target as Element)?.closest?.(".vamisec-file-dialog")) return
    // Reload keys go through: a site the company unblocks must be reloadable.
    if (e instanceof KeyboardEvent && (e.key === "F5" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r"))) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  for (const type of ["keydown", "beforeinput", "paste", "drop", "submit"]) {
    window.addEventListener(type, stop, true)
  }
}

// Returns true when the site is blocked (the caller then stops).
export const applySiteRule = async (host: string): Promise<boolean> => {
  const managed = await managedStore.get().catch(() => null)
  const { rule, name } = siteRuleFor(managed, host)
  const company = managed?.companyName ?? "Your company"
  // The content script also runs in iframes: one message, in the page itself.
  const top = window === window.top
  if (rule === "block") {
    if (top) show(
      `${name} is blocked by ${company}`,
      `Your company doesn't allow ${name} for work. Use an AI tool your company allows instead, or ask your IT team.`,
      [button("Leave this site", false, () => history.length > 1 ? history.back() : window.close())]
    )
    blockInput()
    return true
  }
  if (rule === "warn" && top) {
    const backdrop = show(
      `Careful on ${name}`,
      `${company} asks you to think twice before using ${name}. VamiGuard still hides sensitive data here.`,
      [
        button("Leave this site", true, () => history.back()),
        button("Continue", false, () => backdrop.remove())
      ]
    )
  }
  return false
}
