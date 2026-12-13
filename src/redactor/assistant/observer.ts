// ROLE: WATCH the page for new or changed messages, so the footer's
// "Real values" switch (assistant/revealInChat.ts) also covers messages that
// arrive after it was turned on: the user's sent prompt, the AI reply streaming
// in word by word, or a message the site re-renders.
//
// One MutationObserver on <body>: every added node and every text change is
// handed to revealIn(), which does nothing while the switch is off.

import { ui } from "../state"
import { revealIn } from "./revealInChat"

export const startAssistantObserver = () => {
  if (ui.assistantObserver || !document.body) return
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach(revealIn)
      if (mutation.type === "characterData") revealIn(mutation.target)
    }
  })
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  })
  ui.assistantObserver = observer
}
