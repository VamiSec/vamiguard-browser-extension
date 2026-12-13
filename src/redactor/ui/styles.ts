// ROLE: ALL the CSS for the UI VamiGuard injects into the page.
//
// It is added once as a <style> tag in <head>. Every class starts with
// "vamisec-" so it can never clash with the host site's own styles.
// Sections, in order:
//   mappings panel + its square button (light/dark tokens) · state border (.vamisec-overlay) · footer
//   (.vamisec-badge-container: brand, status, the single action button, compact
//   mode) · underline under sensitive values · gray placeholder badges
//   (.vamisec-chip) · "Real values" switch and its underline.
// Stacking levels depend on the site: see ui/siteConfig.ts (footerZ).

import { LIST_ID, STYLE_ID } from "../config"
import { getSiteConfig } from "./siteConfig"

export const ensureStyles = () => {
  if (document.getElementById(STYLE_ID)) return
  // Stacking level of the footer for this site (ChatGPT draws its tooltips and
  // menus at z-index 50 and its card at 10, so it uses 20: see siteConfig.ts).
  const FOOTER_Z = getSiteConfig().footerZ
  const OVERLAY_Z = FOOTER_Z - 1 // the state border sits just under the footer
  const style = document.createElement("style")
  style.id = STYLE_ID
  style.textContent = `
    /* ── Mappings panel (right) + its square button. Light / dark tokens follow
       the popup's theme (data-theme set by ui/theme.ts). ── */
    #${LIST_ID}, .vamisec-panel-toggle {
      --mp-bg: #061316;          /* card (popup --surface) */
      --mp-row: #0a1d22;         /* row hover / focus (popup --raised) */
      --mp-border: rgba(148, 163, 184, 0.18);
      --mp-text: #e6edf3;
      --mp-muted: #9fb0c0;
      --mp-chip-bg: rgba(148, 163, 184, 0.16);
      --mp-chip-text: #d5dee8;
      --mp-accent: #22d3ee;      /* top accent, focus ring */
      --mp-restore-bg: rgba(34, 211, 238, 0.12);
      --mp-restore-bg-hover: rgba(34, 211, 238, 0.2);
      --mp-restore-text: #7ee6f5;
      --mp-tile-border: rgba(34, 211, 238, 0.45);
      --mp-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      --vg-teal: #22d3ee;        /* right half of the logo (official on-dark) */
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      box-sizing: border-box;
    }
    #${LIST_ID}[data-theme="light"], .vamisec-panel-toggle[data-theme="light"] {
      --mp-bg: #f8fbfc;
      --mp-row: #e4eff1;
      --mp-border: rgba(15, 23, 42, 0.1);
      --mp-text: #0f1b2a;
      --mp-muted: #51606f;
      --mp-chip-bg: #eef2f6;
      --mp-chip-text: #24313f;
      --mp-accent: #00949d;
      --mp-restore-bg: #e0f5f7;
      --mp-restore-bg-hover: #cbecef;
      --mp-restore-text: #006b72;
      --mp-tile-border: rgba(0, 148, 157, 0.45);
      --mp-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      --vg-teal: #007880;        /* official on-light */
    }
    #${LIST_ID} *, .vamisec-panel-toggle * { box-sizing: border-box; }
    #${LIST_ID} svg, .vamisec-panel-toggle svg { display: block; flex: none; }
    /* :where() keeps this reset weaker than the classes below (sizes, weights). */
    :where(#${LIST_ID}) button, .vamisec-panel-toggle {
      font: inherit; letter-spacing: normal; text-transform: none; margin: 0;
    }

    /* Open card: starts at the same top-right corner as the Mappings tab, flush
       with the right edge, content-sized, never below the window (scrolls inside).
       --mp-top is shared with the tab so both line up. */
    #${LIST_ID}, .vamisec-panel-toggle { --mp-top: max(56px, 15vh); } /* high, below site headers */
    #${LIST_ID} {
      position: fixed;
      top: var(--mp-top);
      right: 0;
      width: 340px;
      max-width: calc(100vw - 16px);
      max-height: calc(100vh - var(--mp-top) - 16px);
      display: flex;
      flex-direction: column;
      background: var(--mp-bg);
      color: var(--mp-text);
      border: 1px solid var(--mp-tile-border);   /* same teal edge as the closed tab */
      border-right: 0;
      border-radius: 12px 0 0 12px;
      box-shadow: var(--mp-shadow);
      z-index: 99998;
      /* Closed: clipped down to the tab's 60 x 60 corner. Opening unfolds it
         from that corner to the left and down (the only motion here); closing
         folds it back into the tab. */
      visibility: hidden;
      opacity: 0;
      clip-path: inset(0 0 calc(100% - 60px) calc(100% - 60px) round 12px 0 0 12px);
      pointer-events: none;
      transition:
        clip-path 220ms cubic-bezier(0.4, 0, 1, 1),
        opacity 120ms ease 100ms,
        visibility 0s linear 220ms;
    }
    #${LIST_ID}.open {
      visibility: visible;
      opacity: 1;
      /* Negative insets keep the shadow visible once open. */
      clip-path: inset(-40px 0 -40px -40px round 12px 0 0 12px);
      pointer-events: auto;
      transition:
        clip-path 320ms cubic-bezier(0.22, 0.9, 0.3, 1),
        opacity 120ms ease;
    }
    .vamisec-map-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 12px 8px 16px;
    }
    .vamisec-map-title { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.3; color: var(--mp-text); }
    .vamisec-map-close {
      width: 28px; height: 28px; display: grid; place-items: center;
      background: transparent; border: 0; border-radius: 6px;
      color: var(--mp-muted); cursor: pointer;
    }
    .vamisec-map-close svg { width: 16px; height: 16px; }
    .vamisec-map-close:hover { background: var(--mp-row); color: var(--mp-text); }

    .vamisec-map-list {
      list-style: none; margin: 0; padding: 2px 8px 8px;
      overflow-y: auto; overscroll-behavior: contain; min-height: 0; flex: 1 1 auto;
      scrollbar-width: thin; scrollbar-color: var(--mp-border) transparent; /* thin, like the host page */
    }
    .vamisec-map-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      padding: 7px 8px;
      border-radius: 8px;
    }
    .vamisec-map-row + .vamisec-map-row { margin-top: 2px; }
    .vamisec-map-row:hover, .vamisec-map-row:focus-within { background: var(--mp-row); }
    .vamisec-map-kind { color: var(--mp-muted); }
    .vamisec-map-kind svg { width: 18px; height: 18px; }

    /* One collapsible group per type: header button + its rows. */
    .vamisec-map-group + .vamisec-map-group { margin-top: 2px; }
    .vamisec-map-group-head {
      width: 100%;
      display: flex; align-items: center; gap: 10px;
      padding: 8px; border: 0; border-radius: 8px;
      background: transparent; color: var(--mp-text);
      font-size: 13px; font-weight: 600; text-align: left;
      cursor: pointer;
    }
    .vamisec-map-group-head:hover { background: var(--mp-row); }
    .vamisec-map-group-label { flex: 1 1 auto; }
    .vamisec-map-group-count {
      padding: 1px 7px; border-radius: 6px;
      background: var(--mp-chip-bg); color: var(--mp-chip-text);
      font-size: 12px; font-weight: 500;
    }
    .vamisec-map-chevron { color: var(--mp-muted); }
    .vamisec-map-chevron svg { width: 14px; height: 14px; transition: transform 160ms ease; }
    .vamisec-map-group-head[aria-expanded="true"] .vamisec-map-chevron svg { transform: rotate(90deg); }
    .vamisec-map-sublist { list-style: none; margin: 0; padding: 0 0 4px 20px; }
    .vamisec-map-sublist[hidden] { display: none; }
    .vamisec-map-ph {
      padding: 3px 7px; border-radius: 6px;
      background: var(--mp-chip-bg); color: var(--mp-chip-text);
      font-size: 12px; line-height: 1.3; white-space: nowrap;
    }
    .vamisec-map-check {
      margin-left: 6px; padding: 0 6px; border-radius: 999px;
      background: rgba(249, 115, 22, 0.18); color: #fb923c;
      font-size: 11px; font-weight: 600;
    }
    #${LIST_ID}[data-theme="light"] .vamisec-map-check { background: #ffedd5; color: #9a3412; }
    .vamisec-map-value {
      font-size: 13px; line-height: 1.35; color: var(--mp-text);
      overflow-wrap: anywhere;
    }
    .vamisec-map-value.masked { color: var(--mp-muted); letter-spacing: 0.06em; }

    /* The selected soft undo + Restore control (about 64 x 26, radius 6). */
    .vamisec-map-restore {
      display: inline-flex; align-items: center; gap: 4px;
      height: 26px; padding: 0 8px;
      background: var(--mp-restore-bg); color: var(--mp-restore-text);
      border: 0; border-radius: 6px;
      font-size: 12px; font-weight: 500; line-height: 1;
      cursor: pointer; white-space: nowrap;
    }
    .vamisec-map-restore svg { width: 12px; height: 12px; stroke-width: 2; }
    .vamisec-map-restore:hover { background: var(--mp-restore-bg-hover); }

    .vamisec-map-footer {
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; padding: 9px 16px 11px;
      border-top: 1px solid var(--mp-border);
      font-size: 12.5px; color: var(--mp-muted);
    }
    .vamisec-map-reveal {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 6px; margin-left: -6px;
      background: transparent; border: 0; border-radius: 6px;
      color: var(--mp-muted); cursor: pointer;
    }
    .vamisec-map-reveal[hidden] { display: none; }
    .vamisec-map-reveal svg { width: 16px; height: 16px; }
    .vamisec-map-empty {
      padding: 4px 8px 10px;
      font-size: 13px; line-height: 1.45; color: var(--mp-muted);
    }
    .vamisec-map-reveal:hover { color: var(--mp-text); background: var(--mp-row); }

    #${LIST_ID} button:focus-visible {
      outline: 2px solid var(--mp-accent); outline-offset: 2px;
    }

    /* Closed state: one square tab on the right edge holding the logo, the
       word "Mappings" and the count badge. The button itself is invisible; the
       tab (.vamisec-toggle-tile) is what you see. */
    .vamisec-panel-toggle {
      position: fixed;
      top: var(--mp-top);         /* same top as the open panel */
      right: 0;                   /* flush with the right edge */
      z-index: 99997;
      display: block;
      padding: 0; background: transparent; border: 0;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      cursor: pointer;
      /* Comes back once the panel has folded into it. */
      transition: opacity 140ms ease 180ms, visibility 0s linear 180ms;
    }
    .vamisec-panel-toggle:focus-visible { outline: none; }
    .vamisec-panel-toggle:focus-visible .vamisec-toggle-tile {
      outline: 2px solid var(--mp-accent); outline-offset: -2px;
    }
    .vamisec-toggle-tile {
      position: relative;
      width: 60px; height: 60px;  /* the panel unfolds from this 60 x 60 corner */
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      padding: 0;
      background: var(--mp-bg);
      border: 1px solid var(--mp-tile-border);
      border-right: 0;            /* the tab comes out of the right edge */
      border-radius: 12px 0 0 12px;
      box-shadow: var(--mp-shadow);
    }
    .vamisec-toggle-tile svg { width: 24px; height: 24px; }
    .vamisec-panel-toggle:hover .vamisec-toggle-tile { border-color: var(--mp-accent); }
    .vamisec-toggle-label {
      color: var(--mp-text);
      font-size: 10.5px; font-weight: 600; line-height: 1.2;
    }
    .vamisec-toggle-count {
      position: absolute; top: -7px; left: -7px; /* stays on screen */
      min-width: 18px; height: 18px; padding: 0 4px;
      display: grid; place-items: center;
      background: #007880; color: #ffffff;
      border: 2px solid var(--mp-bg); border-radius: 9px;
      font-size: 11px; font-weight: 600; line-height: 1;
    }
    /* New values saved: the badge pops, the tab glows once, and a bubble slides
       out to the left of the tab, then fades (ui/mappingsPanel.ts notifyAdded). */
    .vamisec-toggle-notice {
      position: absolute;
      top: 50%; right: calc(100% + 10px);
      padding: 7px 12px;
      background: var(--mp-bg); color: var(--mp-text);
      border: 1px solid var(--mp-tile-border); border-radius: 10px;
      box-shadow: var(--mp-shadow);
      font-size: 12.5px; font-weight: 500; line-height: 1.3; white-space: nowrap;
      opacity: 0; transform: translate(8px, -50%);
      pointer-events: none;
      transition: opacity 220ms ease, transform 220ms ease;
    }
    .vamisec-panel-toggle.notice .vamisec-toggle-notice { opacity: 1; transform: translate(0, -50%); }
    .vamisec-panel-toggle.notice .vamisec-toggle-count { animation: vamisec-pop 420ms ease-out; }
    .vamisec-panel-toggle.notice .vamisec-toggle-tile { animation: vamisec-glow 1400ms ease-out; }
    @keyframes vamisec-pop {
      0% { transform: scale(1); }
      40% { transform: scale(1.45); }
      100% { transform: scale(1); }
    }
    @keyframes vamisec-glow {
      0% { box-shadow: var(--mp-shadow), 0 0 0 0 rgba(34, 211, 238, 0.55); }
      100% { box-shadow: var(--mp-shadow), 0 0 0 12px rgba(34, 211, 238, 0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .vamisec-toggle-notice { transition: opacity 220ms ease; transform: translate(0, -50%); }
      .vamisec-panel-toggle.notice .vamisec-toggle-count,
      .vamisec-panel-toggle.notice .vamisec-toggle-tile { animation: none; }
    }
    /* While the panel is open it covers the tab, which fades out quickly. */
    #${LIST_ID}.open + .vamisec-panel-toggle {
      opacity: 0;
      visibility: hidden;
      transition: opacity 120ms ease, visibility 0s linear 120ms;
    }

    @media (prefers-reduced-motion: reduce) {
      #${LIST_ID}, #${LIST_ID}.open,
      .vamisec-panel-toggle, #${LIST_ID}.open + .vamisec-panel-toggle { transition: none; }
    }
    /* ── State border: top + sides only (teal = clear, yellow = items remain) ── */
    .vamisec-overlay {
      position: fixed;
      pointer-events: none;
      z-index: ${OVERLAY_Z};
      box-sizing: border-box;
      border: 2px solid #22d3ee;
      border-bottom-width: 0;
      /* straight sides down to the footer divider, whatever the host radius */
      border-bottom-left-radius: 0 !important;
      border-bottom-right-radius: 0 !important;
      transition: border-color 140ms ease;
    }
    .vamisec-overlay.idle { border-color: #22d3ee; }
    .vamisec-overlay.alert { border-color: #facc15; }

    /* Host card whose bottom corners are squared while the footer is shown. */
    .vamisec-squared {
      border-bottom-left-radius: 0 !important;
      border-bottom-right-radius: 0 !important;
    }

    /* ── Compact footer under the input (neutral gray perimeter and divider) ── */
    /* Colour tokens, shared with the file-upload dialog (ui/fileWarning.ts). */
    .vamisec-badge-container, .vamisec-file-dialog, .vamisec-review-card, .vamisec-select-bubble, .vamisec-model-menu {
      --vg-check-bg: rgba(249, 115, 22, 0.18);
      --vg-check-line: #f97316;
      --vg-check-text: #fdba74;
      --vg-bg: #061316;          /* popup --surface */
      --vg-line: rgba(255, 255, 255, 0.14);
      --vg-text: #f4f7f8;
      --vg-muted: #9aa7ad;
      --vg-btn: #1c232a;
      --vg-review-bg: #0b4f63;
      --vg-review-line: #1aa6c4;
      --vg-review-text: #e8fbff;
      --vg-off-bg: rgba(255, 255, 255, 0.06);
      --vg-off-text: rgba(255, 255, 255, 0.35);
      --vg-teal: #22d3ee;
      --vg-green: #34d399;
      --vg-amber: #facc15;
    }
    .vamisec-badge-container {
      position: fixed;
      z-index: ${FOOTER_Z};
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      padding: 6px 8px 6px 14px;
      background: var(--vg-bg);
      color: var(--vg-text);
      border: 1px solid var(--vg-line);
      border-radius: 0 0 16px 16px;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 13px;
      line-height: 1.3;
      pointer-events: auto;
    }
    .vamisec-badge-container[data-theme="light"], .vamisec-file-dialog[data-theme="light"], .vamisec-review-card[data-theme="light"], .vamisec-select-bubble[data-theme="light"], .vamisec-model-menu[data-theme="light"] {
      --vg-check-bg: #ffedd5;
      --vg-check-line: #ea580c;
      --vg-check-text: #9a3412;
      --vg-bg: #f8fbfc;
      --vg-line: rgba(0, 0, 0, 0.14);
      --vg-text: #0f1a1d;
      --vg-muted: #4d5f66;
      --vg-btn: #ffffff;
      --vg-review-bg: #0f6f84;
      --vg-review-line: #0f6f84;
      --vg-review-text: #ffffff;
      --vg-off-bg: rgba(0, 0, 0, 0.06);
      --vg-off-text: rgba(0, 0, 0, 0.38);
      --vg-teal: #00949d;
      --vg-green: #16a34a;
      --vg-amber: #b45309;
    }
    /* Logo + two-colour name, solid colours, no gradient. */
    .vamisec-brand {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-weight: 700;
      letter-spacing: -0.01em;
      white-space: nowrap;
    }
    .vamisec-brand svg { width: 14px; height: 14px; flex: none; }
    .vamisec-brand .vamisec-vami { color: var(--vg-text); }
    .vamisec-brand .vamisec-guard { color: var(--vg-teal); }
    .vamisec-brand .vamisec-ready { margin-left: 4px; font-weight: 400; color: var(--vg-muted); }
    .vamisec-sep {
      width: 1px;
      height: 18px;
      flex: none;
      background: var(--vg-line);
    }
    /* Status text and its thin icon (dot = active, ring = items remain, check = redacted). */
    .vamisec-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--vg-text);
      white-space: nowrap;
      pointer-events: none;
    }
    .vamisec-status-icon { width: 12px; height: 12px; flex: none; }
    .vamisec-status-icon.ok { color: var(--vg-green); }
    .vamisec-status-icon.warn { color: var(--vg-amber); }
    .vamisec-actions {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-left: auto;
    }
    /* The single action: "Redact" (shield + lock) while values remain, "Restore"
       (undo arrow) once everything is redacted. Icon + word, teal, muted when idle. */
    .vamisec-action-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 30px;
      padding: 0 14px 0 11px;
      border-radius: 8px;
      border: 1px solid var(--vg-review-line);
      background: var(--vg-review-bg);
      color: var(--vg-review-text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background 120ms ease, border-color 120ms ease;
    }
    .vamisec-btn-icon { display: inline-flex; flex: none; }
    .vamisec-btn-icon svg { width: 16px; height: 16px; }
    .vamisec-action-btn:hover:not(:disabled) { filter: brightness(1.12); }
    .vamisec-action-btn:active:not(:disabled) { transform: scale(0.98); }
    .vamisec-action-btn:focus-visible {
      outline: 2px solid var(--vg-teal);
      outline-offset: 2px;
    }

    /* ── File-upload dialog (ui/fileWarning.ts): same tokens as the footer ── */
    .vamisec-file-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.5);
    }
    .vamisec-file-dialog {
      box-sizing: border-box;
      width: min(440px, calc(100% - 32px));
      max-height: calc(100% - 32px);
      overflow: auto;
      padding: 16px;
      background: var(--vg-bg);
      color: var(--vg-text);
      border: 1px solid var(--vg-line);
      border-radius: 16px;
      font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    .vamisec-file-dialog h2 { margin: 0 0 4px; font-size: 15px; }
    .vamisec-file-dialog p { margin: 0 0 12px; color: var(--vg-muted); }
    .vamisec-file-details { margin: 0 0 16px; white-space: pre-wrap; }
    .vamisec-file-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .vamisec-file-actions .vamisec-secondary {
      background: var(--vg-btn);
      border-color: var(--vg-line);
      color: var(--vg-text);
    }
    .vamisec-action-btn:disabled {
      background: var(--vg-off-bg);
      border-color: transparent;
      color: var(--vg-off-text);
      cursor: not-allowed;
    }

    /* "Real values" switch: logo colours when on (teal track, cyan knob). */
    .vamisec-reveal {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 4px 6px; border: 0; border-radius: 8px;
      background: transparent; color: var(--vg-muted);
      font: inherit; font-size: 12px; white-space: nowrap; cursor: pointer;
    }
    .vamisec-reveal:hover { color: var(--vg-text); }
    .vamisec-reveal:focus-visible { outline: 2px solid var(--vg-teal); outline-offset: 2px; }
    .vamisec-switch {
      position: relative; flex: none;
      width: 26px; height: 14px; border-radius: 7px;
      background: var(--vg-off-bg);
      box-shadow: inset 0 0 0 1px var(--vg-line);
      transition: background 160ms ease;
    }
    .vamisec-switch-knob {
      position: absolute; top: 2px; left: 2px;
      width: 10px; height: 10px; border-radius: 50%;
      background: var(--vg-muted);
      transition: transform 160ms ease, background 160ms ease;
    }
    .vamisec-reveal[aria-checked="true"] { color: var(--vg-teal); }
    .vamisec-reveal[aria-checked="true"] .vamisec-switch { background: #00949d; box-shadow: none; }
    .vamisec-reveal[aria-checked="true"] .vamisec-switch-knob { transform: translateX(12px); background: #22d3ee; }
    .vamisec-badge-container[data-theme="light"] .vamisec-reveal[aria-checked="true"] .vamisec-switch-knob { background: #ffffff; }
    @media (prefers-reduced-motion: reduce) {
      .vamisec-switch, .vamisec-switch-knob { transition: none; }
    }

    /* Real values shown in the chat by the switch: soft teal underline. */
    ::highlight(vamisec-revealed) {
      text-decoration: underline;
      text-decoration-color: rgba(34, 211, 238, 0.7);
      text-decoration-thickness: 2px;
    }

    /* Slimmer footer under a single-row input (e.g. while dictating); set by monitor.ts. */
    .vamisec-badge-container[data-density="compact"] {
      min-height: 34px;
      gap: 10px;
      padding: 3px 6px 3px 12px;
      border-radius: 0 0 14px 14px;
      font-size: 12.5px;
    }
    .vamisec-badge-container[data-density="compact"] .vamisec-action-btn {
      min-height: 26px;
      padding: 0 12px 0 9px;
      border-radius: 7px;
    }
    .vamisec-badge-container[data-density="compact"] .vamisec-btn-icon svg {
      width: 14px;
      height: 14px;
    }

    /* ── Underlines under the values still readable in the prompt (ui/highlights.ts),
          drawn without touching the editor's DOM: blue = sensitive, orange = to check ── */
    ::highlight(vamisec-sensitive) {
      text-decoration: underline;
      text-decoration-color: #3b82f6;
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }
    ::highlight(vamisec-check) {
      text-decoration: underline;
      text-decoration-color: #f97316;
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }

    /* ── Soft gray rounded badge behind each redaction placeholder (ui/highlights.ts) ── */
    .vamisec-chips {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: ${OVERLAY_Z};
    }
    .vamisec-chip {
      position: absolute;
      box-sizing: border-box;
      border-radius: 6px;
      background: rgba(125, 138, 158, 0.42);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
    }
    .vamisec-chips[data-theme="light"] .vamisec-chip {
      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14);
    }
    /* Orange: hidden without being sure, the user is asked to check it. */
    .vamisec-chip.review,
    .vamisec-chips[data-theme="light"] .vamisec-chip.review {
      background: rgba(249, 115, 22, 0.35);
      box-shadow: inset 0 0 0 1.5px #f97316;
    }

    /* ── Footer chip "N to check" (opens the review card) ── */
    .vamisec-check-chip {
      flex: none;
      padding: 3px 9px;
      border: 1px solid var(--vg-check-line);
      border-radius: 999px;
      background: var(--vg-check-bg);
      color: var(--vg-check-text);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }
    .vamisec-check-chip[hidden] { display: none; }

    /* ── Layer 2 model chip in the footer (ui/modelStatus.ts) ── */
    .vamisec-model-chip {
      flex: none;
      display: inline-flex; align-items: center; gap: 6px;
      padding: 3px 6px; margin: 0;
      border: 0; border-radius: 7px;
      background: transparent; color: var(--vg-muted);
      font: inherit; font-size: 12px; white-space: nowrap;
      font-variant-numeric: tabular-nums; /* download numbers don't jiggle */
      cursor: pointer;
    }
    .vamisec-model-chip:hover, .vamisec-model-chip[aria-expanded="true"] {
      background: var(--vg-off-bg); color: var(--vg-text);
    }
    .vamisec-model-chip:focus-visible { outline: 2px solid var(--vg-teal); outline-offset: 1px; }
    .vamisec-model-caret { font-size: 9px; opacity: 0.7; }
    .vamisec-model-chip[hidden] { display: none; }
    .vamisec-model-chip::before {
      content: ""; width: 7px; height: 7px; border-radius: 50%;
      background: var(--vg-muted);
    }
    .vamisec-model-chip[data-state="ready"]::before { background: var(--vg-green); }
    .vamisec-model-chip[data-state="idle"]::before { background: var(--vg-muted); }
    .vamisec-model-chip[data-state="off"]::before,
    .vamisec-model-chip[data-state="error"]::before { background: #ef4444; }
    .vamisec-model-chip[data-state="downloading"]::before,
    .vamisec-model-chip[data-state="loading"]::before {
      background: var(--vg-amber);
      animation: vamisec-blink 1s ease-in-out infinite;
    }
    @keyframes vamisec-blink { 50% { opacity: 0.3; } }

    /* ── Model menu, opened by the model chip (ui/modelStatus.ts) ── */
    .vamisec-model-menu {
      position: fixed;
      z-index: ${FOOTER_Z};
      box-sizing: border-box;
      min-width: 270px; padding: 6px;
      background: var(--vg-bg); color: var(--vg-text);
      border: 1px solid var(--vg-line); border-radius: 12px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
      font: 13px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
      animation: vamisec-review-in 120ms ease-out;
    }
    .vamisec-model-menu[hidden] { display: none; }
    .vamisec-model-title { padding: 4px 8px 6px; color: var(--vg-muted); font-size: 11.5px; font-weight: 600; }
    .vamisec-model-item {
      display: flex; align-items: flex-start; gap: 10px; width: 100%;
      padding: 8px; border: 0; border-radius: 8px;
      background: transparent; color: inherit; font: inherit; text-align: left;
      cursor: pointer;
    }
    .vamisec-model-item:hover { background: var(--vg-off-bg); }
    .vamisec-model-item:focus-visible { outline: 2px solid var(--vg-teal); outline-offset: -2px; }
    .vamisec-model-radio {
      flex: none; width: 14px; height: 14px; margin-top: 2px; box-sizing: border-box;
      border: 2px solid var(--vg-muted); border-radius: 50%;
    }
    .vamisec-model-item[aria-checked="true"] .vamisec-model-radio {
      border-color: var(--vg-teal); background: radial-gradient(var(--vg-teal) 45%, transparent 50%);
    }
    .vamisec-model-text { display: flex; flex-direction: column; gap: 2px; }
    .vamisec-model-name { font-weight: 600; }
    .vamisec-model-detail { color: var(--vg-muted); font-size: 12px; }
    .vamisec-model-live { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--vg-muted); }
    .vamisec-model-live::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--vg-muted); }
    .vamisec-model-live[data-state="ready"]::before { background: var(--vg-green); }
    .vamisec-model-live[data-state="off"]::before, .vamisec-model-live[data-state="error"]::before { background: #ef4444; }
    .vamisec-model-live[data-state="downloading"]::before, .vamisec-model-live[data-state="loading"]::before { background: var(--vg-amber); }
    @media (prefers-reduced-motion: reduce) {
      .vamisec-model-chip::before { animation: none !important; }
    }
    .vamisec-check-chip:hover { filter: brightness(1.12); }
    .vamisec-check-chip:focus-visible { outline: 2px solid var(--vg-check-line); outline-offset: 2px; }

    /* ── "Hide" / "Restore" bubble over a selection in the prompt (ui/selectionHide.ts) ── */
    .vamisec-select-bubble {
      position: fixed;
      z-index: ${FOOTER_Z};
      display: inline-flex; align-items: center; gap: 2px;
      padding: 4px;
      background: var(--vg-bg); color: var(--vg-text);
      border: 1px solid var(--vg-line); border-radius: 10px;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
      font: 600 12.5px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
      animation: vamisec-review-in 120ms ease-out;
    }
    .vamisec-select-bubble[hidden] { display: none; }
    .vamisec-select-icon { display: inline-flex; padding: 0 4px 0 6px; }
    .vamisec-select-icon svg { width: 14px; height: 14px; }
    .vamisec-select-bubble button {
      padding: 6px 10px; border: 0; border-radius: 7px;
      background: transparent; color: var(--vg-text);
      font: inherit; cursor: pointer; white-space: nowrap;
    }
    .vamisec-select-bubble button:hover { background: var(--vg-off-bg); }
    .vamisec-select-bubble .vamisec-select-action { color: var(--vg-teal); }
    .vamisec-select-bubble .vamisec-select-remove { color: var(--vg-muted); font-weight: 500; }
    .vamisec-select-bubble button:focus-visible { outline: 2px solid var(--vg-teal); outline-offset: -2px; }
    .vamisec-select-sep { width: 1px; height: 16px; background: var(--vg-line); }

    /* ── "Is this sensitive?" card above the prompt box (ui/reviewCard.ts) ── */
    .vamisec-review-card {
      position: fixed;
      z-index: ${FOOTER_Z};
      box-sizing: border-box;
      width: 320px;
      max-width: calc(100vw - 16px);
      padding: 12px 14px;
      background: var(--vg-bg);
      color: var(--vg-text);
      border: 1.5px solid var(--vg-check-line);
      border-radius: 14px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
      font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
      animation: vamisec-review-in 160ms ease-out;
    }
    .vamisec-review-card[hidden] { display: none; }
    @keyframes vamisec-review-in {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .vamisec-review-card { animation: none; }
    }
    .vamisec-review-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .vamisec-review-icon { display: inline-flex; color: var(--vg-check-line); }
    .vamisec-review-icon svg { width: 18px; height: 18px; }
    .vamisec-review-title { font-size: 14px; font-weight: 600; }
    .vamisec-review-count { margin-left: auto; font-size: 12px; color: var(--vg-muted); }
    .vamisec-review-close {
      margin-left: auto;
      width: 24px; height: 24px;
      border: 0; border-radius: 6px;
      background: transparent; color: var(--vg-muted);
      font: inherit; font-size: 18px; line-height: 1;
      cursor: pointer;
    }
    .vamisec-review-count + .vamisec-review-close { margin-left: 0; }
    .vamisec-review-close:hover { background: var(--vg-off-bg); color: var(--vg-text); }
    .vamisec-review-text { margin: 0 0 10px; color: var(--vg-muted); }
    .vamisec-review-value {
      padding: 1px 6px;
      border-radius: 6px;
      background: var(--vg-check-bg);
      color: var(--vg-check-text);
      font-weight: 600;
    }
    .vamisec-review-actions { display: flex; gap: 8px; }
    .vamisec-review-actions button {
      flex: 1;
      min-height: 30px;
      border-radius: 8px;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .vamisec-review-keep {
      border: 1px solid var(--vg-review-line);
      background: var(--vg-review-bg);
      color: var(--vg-review-text);
    }
    .vamisec-review-show {
      border: 1px solid var(--vg-line);
      background: var(--vg-btn);
      color: var(--vg-text);
    }
    .vamisec-review-actions button:hover { filter: brightness(1.12); }
    .vamisec-review-actions button:focus-visible,
    .vamisec-review-close:focus-visible { outline: 2px solid var(--vg-teal); outline-offset: 2px; }

  `
  document.head.appendChild(style)
}
