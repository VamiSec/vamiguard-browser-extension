// ROLE: show one-line status messages ("Redacted 3 items", "Prompt is empty",
// ...) in the badge above the prompt box.
//
// While the badge is red ("Possible secret detected") the alert text wins and
// status messages are ignored.

import { ui } from "../state"

export const updateStatus = (text: string) => {
  if (ui.monitorBadge) {
    const isAlert = ui.monitorBadge.classList.contains("alert")
    if (!isAlert) ui.monitorBadge.textContent = text
  }
}
