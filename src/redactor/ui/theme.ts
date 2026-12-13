// ROLE: apply the popup's System / Light / Dark choice (settings.uiTheme) to the
// surfaces VamiGuard draws itself (the Mappings panel and its button). The host
// page keeps its own theme. Changes made in the popup or in the OS apply live.
//
// An element opts in with the attribute data-vamisec-themed; this file sets its
// data-theme="light" | "dark", which ui/styles.ts reads.

import { settingsStore } from "../../shared/storage"
import type { Settings } from "../../shared/types"

type Theme = "light" | "dark"

const systemDark = () =>
  window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true

// Same rule as the popup: "system" (or no choice yet) follows the OS.
const resolve = (choice: Settings["uiTheme"] | undefined): Theme =>
  choice === "light" || choice === "dark" ? choice : systemDark() ? "dark" : "light"

const apply = (theme: Theme) =>
  document
    .querySelectorAll<HTMLElement>("[data-vamisec-themed]")
    .forEach((el) => el.setAttribute("data-theme", theme))

const refresh = () =>
  settingsStore
    .get()
    .then((settings) => apply(resolve(settings.uiTheme)))
    .catch(() => apply(resolve("system")))

// Call once, after the themed elements exist.
export const startThemeSync = () => {
  refresh()
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", refresh)
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === "local" && changes.settings) refresh()
  })
}
