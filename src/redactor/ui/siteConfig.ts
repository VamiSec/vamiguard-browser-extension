// ROLE: one place for everything that differs from one site to another.
//
// To fix a site after it changes its page, edit ITS entry below. Sites not listed
// here get DEFAULTS, so a new site works with safe values until it is tuned.
// Each entry holds the values measured on that site (see docs/input-box-guide.md,
// section 4): do not change them without re-checking that site.

export interface SiteConfig {
  // Add a bottom margin to the prompt card so what the site shows under it
  // (toolbar, suggestions, disclaimer) moves below the footer, and square its
  // bottom corners.
  reserveSpace: boolean
  // z-index of the footer. The state border sits one level under it.
  footerZ: number
  // A prompt card shorter than this (px) is a single row: use the compact footer.
  compactBelowPx: number
  // Keep the placeholders atomic (caret, Backspace, Delete, arrows). Switch off
  // for a site whose editor misbehaves with it.
  guard: boolean
}

const DEFAULTS: SiteConfig = {
  reserveSpace: false,
  footerZ: 999999,
  compactBelowPx: 70,
  guard: true
}

// Only the fields that differ from DEFAULTS.
const SITES: Record<string, Partial<SiteConfig>> = {
  "chatgpt.com": { reserveSpace: true, footerZ: 20 },
  // Claude: card wrapper z 5 (conversation), header 10, sidebar 20, menus 120,
  // tooltips 130. 8 keeps the footer above the card and below all of those.
  // reserveSpace squares the card's 14px bottom corners and lifts the card so
  // card + footer keep the page's original bottom margin.
  "claude.ai": { reserveSpace: true, footerZ: 8 },
  // Gemini: page layers 1-4, Upload & tools menu 1000 (opens over the footer),
  // Google account menus 986-991. 5 keeps the footer above the card, below those.
  // reserveSpace squares the card's 32px bottom corners and lifts the card.
  "gemini.google.com": { reserveSpace: true, footerZ: 5 },
  // Grok: card inside a form at z 10, header 25, menus 150-200 (open upward),
  // tooltips and toasts 300. 15 keeps the footer above the card and below those.
  // reserveSpace squares the 24px bottom corners.
  "grok.com": { reserveSpace: true, footerZ: 15 },
  // Copilot: card container at z 3, side drawer 1-2, Fluent menus and tooltips
  // 1000000. 5 keeps the footer above the card. reserveSpace squares the 32px
  // bottom corners and pushes the suggestion chips below the footer.
  "copilot.cloud.microsoft": { reserveSpace: true, footerZ: 5 },
  "copilot.microsoft.com": { reserveSpace: true, footerZ: 5 },
  "m365.cloud.microsoft": { reserveSpace: true, footerZ: 5 },
  // DeepSeek: chat list at z 0, sidebar 8-21, floating menus layer 1001,
  // notifications 1500. 5 keeps the footer above the card and below those.
  // reserveSpace squares the 24px bottom corners and lifts the card so the
  // footer fits on screen above the "AI-generated" note.
  "chat.deepseek.com": { reserveSpace: true, footerZ: 5 }
}

export const getSiteConfig = (
  hostname: string = window.location.hostname
): SiteConfig => ({ ...DEFAULTS, ...SITES[hostname] })
