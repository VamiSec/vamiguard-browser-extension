import React, { useEffect, useRef } from "react"

import buildings from "data-base64:../../assets/icons/buildings.svg"

import { IconBack, IconLock, LogoMark } from "./icons"

export const Wordmark: React.FC = () => (
  <h1 className="wordmark" aria-label="VamiGuard">
    <LogoMark className="mark" />
    <span className="vami">Vami</span>
    <span className="guard">Guard</span>
  </h1>
)

// Native checkbox with role="switch": Space toggles, Tab reaches it, and the
// state is announced. `label` is its accessible name. `locked` = set by the
// company policy: greyed out with a lock, the employee can't change it.
export const Switch: React.FC<{
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  locked?: boolean
}> = ({ checked, onChange, label, disabled, locked }) => (
  <>
    {locked ? <LockBadge /> : null}
    <span className="switch" title={locked ? "Set by your company" : undefined}>
      <input
        type="checkbox"
        role="switch"
        aria-label={locked ? `${label} (set by your company)` : label}
        checked={checked}
        disabled={disabled || locked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true" />
    </span>
  </>
)

export const LockBadge: React.FC = () => <IconLock className="lock-badge" aria-hidden="true" />

export const Checkbox: React.FC<{
  checked: boolean
  onChange: (next: boolean) => void
  label: string
}> = ({ checked, onChange, label }) => (
  <span className="check">
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="check-box" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
        <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  </span>
)

// Status text always accompanies the colour dot (never colour alone).
export const Message: React.FC<{
  tone: "ok" | "warn" | "err"
  children: React.ReactNode
  id?: string
  alert?: boolean
}> = ({ tone, children, id, alert }) => (
  <div
    id={id}
    className={`msg ${tone}`}
    role={alert ? "alert" : "status"}>
    <span className="dot" style={{ background: "currentColor" }} aria-hidden="true" />
    <span>{children}</span>
  </div>
)

// Segmented control built from native radios: arrow keys move the selection.
export function Segmented<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  iconsOnly,
  full,
  disabled
}: {
  name: string
  legend: string
  value: T
  options: { value: T; label: string; icon?: React.ReactNode }[]
  onChange: (next: T) => void
  iconsOnly?: boolean
  full?: boolean
  disabled?: boolean
}) {
  return (
    <fieldset
      disabled={disabled}
      className={`seg${iconsOnly ? " icons" : ""}${full ? " full" : ""}`}>
      <legend className="sr-only">{legend}</legend>
      {options.map((opt) => (
        <label key={opt.value} title={opt.label}>
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
            aria-label={iconsOnly ? opt.label : undefined}
          />
          <span className="seg-label">
            {opt.icon}
            {iconsOnly ? null : opt.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

// Header for secondary screens: back button + wordmark.
export const SubHeader: React.FC<{ onBack: () => void; backLabel: string }> = ({
  onBack,
  backLabel
}) => (
  <header className="header has-back">
    <button type="button" className="icon-btn" onClick={onBack} aria-label={backLabel}>
      <IconBack />
    </button>
    <Wordmark />
  </header>
)

// `join`: the browser isn't linked to a company yet. The company button (the Enterprise way in) sits top right.
export const MainHeader: React.FC<{ join?: { label: string; onClick: () => void } }> = ({ join }) => (
  <header className="header">
    <Wordmark />
    <span className="spacer" />
    {join ? (
      <button type="button" className="company-btn" onClick={join.onClick}>
        <span className="company-ico" style={{ ["--src" as string]: `url("${buildings}")` }} aria-hidden="true" />
        {join.label}
      </button>
    ) : null}
  </header>
)

// Heading that receives focus when its screen opens, so keyboard and
// screen-reader users land at the top of the new view.
export const ViewTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <h2 className="view-title" tabIndex={-1} ref={ref}>
      {children}
    </h2>
  )
}
