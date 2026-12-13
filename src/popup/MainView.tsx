import React from "react"

import type { Country } from "../redactor/layers/rules/national/types"
import type { ManagedState, Settings } from "../shared/types"
import { CATEGORIES } from "./builtins"
import { countrySummary } from "./countries"
import { FLAGS } from "./flags"
import {
  IconBook,
  IconChevron,
  IconFile,
  IconGlobe,
  IconLock,
  IconMonitor,
  IconMoon,
  IconRules,
  IconSun,
  IconUser
} from "./icons"
import { LockBadge, MainHeader, Segmented, Switch } from "./ui"

type Theme = Settings["uiTheme"]
type Mode = NonNullable<Settings["protectionMode"]>

// Regex only = rules (Layer 1). Enhanced = rules + names, addresses and
// organisations (Layer 2). See docs/layers-plan.md.
const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "regex", label: "Regex only" },
  { value: "enhanced", label: "Enhanced" }
]

export const THEME_OPTIONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "system", label: "System", icon: <IconMonitor /> },
  { value: "light", label: "Light", icon: <IconSun /> },
  { value: "dark", label: "Dark", icon: <IconMoon /> }
]

const SET_BY_COMPANY = "Set by your company"

export const MainView: React.FC<{
  settings: Settings
  ruleCount: number
  countries: Country[]
  update: (patch: Partial<Settings>) => void
  // Settings the company policy sets (shown greyed out with a lock).
  locked: Set<string>
  managed: ManagedState | null
  setUpByIt: boolean // Intune set a company code: the employee only adds their email
  openRules: () => void
  openBuiltIn: () => void
  openCountries: () => void
  openJoin: () => void
  leaveCompany: () => void
}> = ({
  settings,
  ruleCount,
  countries,
  update,
  locked,
  managed,
  setUpByIt,
  openRules,
  openBuiltIn,
  openCountries,
  openJoin,
  leaveCompany
}) => {
  const active = settings.enablePiiRedactor
  return (
    <>
      <MainHeader
        join={managed ? undefined : { label: setUpByIt ? "Finish setup" : "Join company", onClick: openJoin }}
      />

      {managed ? (
        <div className="custom-row managed-row">
          <IconLock className="ico" />
          <span style={{ flex: 1 }}>
            Managed by <strong>{managed.companyName}</strong>
            {managed.policy ? ` · v${managed.policy.version}` : ""}
          </span>
          {managed.installedByIt ? null : (
            <button type="button" className="link-btn" onClick={leaveCompany}>
              Leave company
            </button>
          )}
        </div>
      ) : null}

      <div className="status-row">
        <span className="status" aria-live="polite">
          <span className={`dot ${active ? "ok" : "warn"}`} aria-hidden="true" />
          {active ? "Protection active" : "Protection paused"}
        </span>
        <Switch
          label="Protection"
          checked={active}
          locked={locked.has("enablePiiRedactor")}
          onChange={(next) => update({ enablePiiRedactor: next })}
        />
      </div>

      <div className="custom-row">
        <IconUser className="ico" />
        <span style={{ flex: 1 }}>Detection</span>
        {locked.has("protectionMode") ? <LockBadge /> : null}
        <Segmented
          name="protection-mode"
          legend="Detection"
          disabled={locked.has("protectionMode")}
          value={settings.protectionMode === "enhanced" ? "enhanced" : "regex"}
          options={MODE_OPTIONS}
          onChange={(protectionMode) => update({ protectionMode })}
        />
      </div>

      <section aria-labelledby="sensitive-heading">
        <h2 id="sensitive-heading" className="view-title" style={{ margin: "16px 16px 8px" }}>
          Sensitive data
        </h2>
        <div className={`grid${active ? "" : " paused"}`}>
          {CATEGORIES.map(({ key, short, Icon }) => (
            <label key={key} className="grid-cell">
              <Icon className="ico" />
              <span className="name">{short}</span>
              <Switch
                label={short}
                checked={settings[key] !== false}
                locked={locked.has(key)}
                onChange={(next) => update({ [key]: next })}
              />
            </label>
          ))}
        </div>
        <div className="custom-row">
          <label>
            <IconRules className="ico" />
            <span>Custom rules</span>
            <Switch
              label="Custom rules"
              checked={settings.redactCustomPatterns !== false}
              locked={locked.has("redactCustomPatterns")}
              onChange={(next) => update({ redactCustomPatterns: next })}
            />
          </label>
          <button
            type="button"
            className="link-btn"
            onClick={openRules}
            disabled={locked.has("customRules")}
            title={locked.has("customRules") ? "Your company doesn't allow personal rules" : undefined}>
            Manage {ruleCount} {ruleCount === 1 ? "rule" : "rules"}
            <IconChevron />
          </button>
        </div>
        <div className="custom-row">
          <IconGlobe className="ico" />
          <span>National IDs</span>
          <button
            type="button"
            className="link-btn"
            onClick={openCountries}
            disabled={locked.has("nationalCountries")}
            title={locked.has("nationalCountries") ? SET_BY_COMPANY : undefined}
            aria-label={`National IDs: ${countrySummary(countries)}. Choose countries`}>
            {locked.has("nationalCountries") ? <LockBadge /> : null}
            {countries.length && countries.length <= 4 ? (
              <span className="flag-stack" aria-hidden="true">
                {countries.map((c) => (
                  <img key={c} className="flag" src={FLAGS[c]} alt="" title={c} />
                ))}
              </span>
            ) : (
              countrySummary(countries)
            )}
            <IconChevron />
          </button>
        </div>
        <div className="custom-row">
          <label style={{ flex: 1 }}>
            <IconFile className="ico" />
            <span style={{ flex: 1 }}>Scan attached files</span>
            <Switch
              label="Scan attached files"
              checked={settings.scanFiles !== false}
              onChange={(next) => update({ scanFiles: next })}
            />
          </label>
        </div>
      </section>

      <footer className="footer">
        <button type="button" className="link-btn" onClick={openBuiltIn}>
          <IconBook />
          Built-in rules
          <IconChevron />
        </button>
        <Segmented
          name="theme-main"
          legend="Theme"
          iconsOnly
          value={settings.uiTheme}
          options={THEME_OPTIONS}
          onChange={(uiTheme) => update({ uiTheme })}
        />
      </footer>
    </>
  )
}
