// ROLE: find the visible "card" around the prompt box, so the blue/red outline
// hugs the whole input area and not just the tiny text field inside it.
//
// Two strategies:
//   1. Hardcoded rules for sites we know (ChatGPT, Gemini, Grok, Copilot).
//   2. For any other site, SCORE each ancestor of the prompt box (rounded
//      corners, padding, a border, buttons inside, ...) and pick the best one.

import { isCopilotHost } from "../config"

export const findVisualContainer = (promptEl: HTMLElement): HTMLElement => {
  const promptRect = promptEl.getBoundingClientRect()

  // ── Strategy 1: known sites ──
  if (window.location.hostname === "chatgpt.com") {
    // Current ChatGPT markup: the composer card (signed in) or the landing form (signed out).
    const composerBody = promptEl.closest("[data-composer-body]")
    if (composerBody) {
      // Home / Work: the body is the rounded card. In a conversation the rounded
      // dark card is the root around it, and the body is a transparent child
      // with no radius - outline that root instead.
      const radius = parseFloat(getComputedStyle(composerBody).borderTopLeftRadius || "0")
      const surface = composerBody.closest("[data-composer-surface-variant]")
      return (radius === 0 && surface ? surface : composerBody) as HTMLElement
    }
    const landingForm = promptEl.closest("form[data-landing]")
    if (landingForm) return landingForm as HTMLElement
    // Older markup, kept as a fallback.
    const editContainer = promptEl.closest(".bg-token-main-surface-tertiary.rounded-3xl")
    if (editContainer) return editContainer as HTMLElement
    const composerSurface = promptEl.closest('[data-composer-surface="true"]')
    if (composerSurface) return composerSurface as HTMLElement
  }

  if (window.location.hostname === 'gemini.google.com') {
    const isEditMode = promptEl.getAttribute('aria-label')?.includes('Modifier le prompt') ||
      promptEl.getAttribute('aria-label')?.includes('Edit prompt') ||
      promptEl.closest('.mat-mdc-text-field-wrapper.mdc-text-field--outlined')
    if (isEditMode) {
      const editContainer = promptEl.closest('.mat-mdc-text-field-wrapper.mdc-text-field--outlined')
      if (editContainer) return editContainer as HTMLElement
      const mdcContainer = promptEl.closest('.mdc-text-field')
      if (mdcContainer) return mdcContainer as HTMLElement
    } else {
      const inputAreaV2 = promptEl.closest('input-area-v2')
      if (inputAreaV2) return inputAreaV2 as HTMLElement
    }
  }

  if (window.location.hostname === 'grok.com') {
    const messageBubble = promptEl.closest('.message-bubble')
    if (messageBubble) return messageBubble as HTMLElement
    // Current markup: the rounded card around the textarea AND its button row.
    const queryBar = promptEl.closest('.query-bar')
    if (queryBar) return queryBar as HTMLElement
    // Voice mode replaces .query-bar with this card (textarea + voice buttons).
    // parentElement first: the textarea's own class also mentions "voice-bar".
    const voiceBar = promptEl.parentElement?.closest('[class*="@container/voice-bar"]')
    if (voiceBar) return voiceBar as HTMLElement
    let current = promptEl.parentElement
    let depth = 0
    let bestContainer = promptEl
    while (current && current !== document.body && depth < 15) {
      depth++
      const rect = current.getBoundingClientRect()
      const style = window.getComputedStyle(current)
      const borderRadius = parseFloat(style.borderRadius || "0")
      if (borderRadius >= 20 && rect.width > promptRect.width * 1.1 && rect.width < window.innerWidth * 0.95) {
        bestContainer = current
        break
      }
      current = current.parentElement
    }
    return bestContainer
  }

  if (isCopilotHost()) {
    const hardcoded = document.querySelector('#m365-chat-input-shared-wrapper') as HTMLElement
    if (hardcoded) return hardcoded
    const editor = document.querySelector('#m365-chat-editor-target-element') as HTMLElement
    if (editor) {
      // Matches fai-ChatInput__inputWrapper and the newer fai-BebopLiteChatInput__inputWrapper.
      const wrapper = editor.closest('[class*="ChatInput__inputWrapper"]') as HTMLElement
      if (wrapper) return wrapper
    }
  }

  // ── Strategy 2: score up to 10 ancestors and keep the best ──
  let best = promptEl
  let bestScore = 0
  let current = promptEl.parentElement
  let depth = 0
  while (current && current !== document.body && depth < 10) {
    depth++
    const rect = current.getBoundingClientRect()
    // Skip full-page wrappers (too wide / too tall to be the input card).
    if (rect.width > window.innerWidth * 0.95 || rect.height > 600) { current = current.parentElement; continue }
    const style = window.getComputedStyle(current)
    let score = 0
    // Wider than the text field itself = probably the surrounding card
    const widthRatio = rect.width / promptRect.width
    if (widthRatio > 1.2) score += (widthRatio - 1) * 15
    // Rounded corners look like a chat input card
    const borderRadius = parseFloat(style.borderRadius || "0")
    if (borderRadius >= 6) score += 8
    if (borderRadius >= 16) score += 4
    // Has inner spacing
    const padding = parseFloat(style.paddingLeft || "0") + parseFloat(style.paddingRight || "0")
    if (padding > 10) score += 3
    // Has a visible border
    if (style.border && style.border !== 'none') score += 3
    // Lays out its children (text field + buttons)
    if (style.display === 'flex' || style.display === 'grid') score += 4
    // Contains a button (the send button)
    if (current.querySelector('button')) score += 6
    // Not much taller than the text field
    const heightRatio = rect.height / promptRect.height
    if (heightRatio >= 1 && heightRatio <= 2.5) score += 4
    // Prefer closer ancestors
    score -= depth * 0.3
    if (score > bestScore) { bestScore = score; best = current }
    current = current.parentElement
  }
  // If nothing scored well enough, just outline the text field itself.
  return bestScore > 8 ? best : promptEl
}
