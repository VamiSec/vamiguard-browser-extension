// ROLE: per-site CSS selectors for the AI's replies.
//
// Pure data. If a site adds an editable block inside its replies and VamiGuard
// starts treating it as the prompt box, add that reply's root here.

// The root of an AI reply. An editable area INSIDE one (e.g. ChatGPT's
// "Writing" block) is never a prompt box, even when it gets the focus.
// Kept narrow on purpose: broad selectors such as ".message-bubble" also wrap
// the user's own edit box on some sites (Grok).
export const AI_REPLY_ROOT_SELECTORS = [
  "[data-message-author-role='assistant']", // ChatGPT
  "[data-content-search-unit-key*=':assist']", // ChatGPT (:assist and :assistant)
  "[data-testid='chatgpt-writing-block']", // ChatGPT Writing block
  "[data-testid='assistant-message']", // Claude
  "model-response" // Gemini
]
