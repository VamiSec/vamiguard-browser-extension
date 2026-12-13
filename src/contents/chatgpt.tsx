// ROLE: the content-script ENTRY POINT. Plasmo injects this file into web pages.
//
// Despite the name, it runs on every supported AI site (ChatGPT, Claude,
// Gemini, Grok, Copilot, DeepSeek). It contains no logic of its own: it only
// declares where to run (`config`) and calls init(). All the real code lives
// in src/redactor/ - see src/redactor/README.md for a map of the folders.


import type { PlasmoCSConfig } from "plasmo"

import { init } from "../redactor/init"

// Plasmo reads this to build manifest.json: inject on every URL (init() then
// filters by site), after the page has loaded, and also inside iframes.
export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],
  run_at: "document_end",
  all_frames: true
}

init()

// Plasmo requires a default export; we draw our own UI, so render nothing.
const ChatGPTContent = () => null
export default ChatGPTContent
