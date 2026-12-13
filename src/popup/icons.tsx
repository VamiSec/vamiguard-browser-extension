import React from "react"

// Outline icons, 24px grid, drawn with currentColor so they follow the theme.
const make =
  (paths: React.ReactNode) =>
  (props: React.SVGProps<SVGSVGElement>) => (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}>
      {paths}
    </svg>
  )

// VamiGuard brand mark (from Logo-assets). Solid fills, themed via CSS vars.
const MARK_PATH =
  "M96 16 L30 58 Q16 66 16 82 L16 156 Q16 174 30 184 L122 246 L122 198 L46 100 L96 136 Z"
export const LogoMark = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    viewBox="32 32 224 230"
    aria-hidden="true"
    focusable="false"
    {...props}>
    <g transform="translate(16 16)">
      <path fill="var(--mark-a)" d={MARK_PATH} />
      <path
        fill="var(--mark-b)"
        transform="translate(256 0) scale(-1 1)"
        d={MARK_PATH}
      />
      <rect x="112" y="96" width="32" height="22" fill="var(--mark-b)" />
    </g>
  </svg>
)

export const IconMail = make(
  <>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </>
)
export const IconPhone = make(
  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
)
export const IconCard = make(
  <>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 10h18M7 15h2" />
  </>
)
export const IconUser = make(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </>
)
export const IconGlobe = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" />
  </>
)
export const IconPassport = make(
  <>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <circle cx="12" cy="10" r="2.5" />
    <path d="M9 16.5h6" />
  </>
)
export const IconLock = make(
  <>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </>
)
export const IconCode = make(<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14" />)
export const IconRules = make(
  <>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M14 3v5h5M9 12h7M9 16h7" />
  </>
)
export const IconBook = make(
  <path d="M3 5.5C5 4.5 8 4.5 12 6.5c4-2 7-2 9-1v13c-2-1-5-1-9 1-4-2-7-2-9-1zM12 6.5v13" />
)
export const IconBack = make(<path d="m15 5-7 7 7 7" />)
export const IconChevron = make(<path d="m9 5 7 7-7 7" />)
export const IconPlus = make(<path d="M12 5v14M5 12h14" />)
export const IconPencil = make(
  <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />
)
export const IconDots = make(
  <>
    <circle cx="12" cy="5" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="19" r="1.2" fill="currentColor" />
  </>
)
export const IconTrash = make(
  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
)
export const IconUpload = make(<path d="M12 16V4M7 9l5-5 5 5M4 20h16" />)
export const IconDownload = make(<path d="M12 4v12M7 11l5 5 5-5M4 20h16" />)
export const IconFile = make(
  <>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M14 3v5h5" />
  </>
)
export const IconAlert = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.01" />
  </>
)
export const IconCheck = make(<path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth="2.6" />)
export const IconMonitor = make(
  <>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </>
)
export const IconSun = make(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </>
)
export const IconMoon = make(<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />)
export const IconCopy = make(
  <>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </>
)
