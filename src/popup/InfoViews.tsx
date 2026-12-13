import React, { useState } from "react"

import type { Settings } from "../shared/types"
import { CATEGORIES, type Category } from "./builtins"
import { IconChevron, IconCopy } from "./icons"
import { Message, SubHeader, Switch, ViewTitle } from "./ui"

export const BuiltInView: React.FC<{
  settings: Settings
  update: (patch: Partial<Settings>) => void
  locked: Set<string>
  onBack: () => void
  onOpen: (key: Category["key"]) => void
}> = ({ settings, update, locked, onBack, onOpen }) => (
  <>
    <SubHeader onBack={onBack} backLabel="Back" />
    <div className="view-body">
      <ViewTitle>Built-in rules</ViewTitle>
      <ul className="rows">
        {CATEGORIES.map(({ key, long, Icon }) => (
          <li key={key}>
            <button
              type="button"
              className="row-link"
              onClick={() => onOpen(key)}
              aria-label={`${long}: view patterns`}>
              <Icon className="ico" />
              <span>{long}</span>
              <IconChevron className="chev" />
            </button>
            <Switch
              label={long}
              checked={settings[key] !== false}
              locked={locked.has(key)}
              onChange={(next) => update({ [key]: next })}
            />
          </li>
        ))}
      </ul>
      <p className="hint">Built-in detection patterns are read-only.</p>
    </div>
  </>
)

export const BuiltInDetail: React.FC<{
  category: Category
  onBack: () => void
}> = ({ category, onBack }) => {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const copy = async () => {
    const text = category.patterns.map((p) => `${p.label}: ${p.source}`).join("\n")
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setCopyFailed(false)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <>
      <SubHeader onBack={onBack} backLabel="Back to built-in rules" />
      <div className="view-body">
        <ViewTitle>{category.long}</ViewTitle>
        <p className="lede">Read-only patterns used to detect this category.</p>
        <div className="scroll">
          {category.patterns.map((p) => (
            <div className="pattern-block" key={p.label}>
              <span className="pname">{p.label}</span>
              <code>{p.source}</code>
            </div>
          ))}
        </div>
        <div className="btn-stack">
          <button type="button" className="btn" onClick={copy}>
            <IconCopy />
            Copy patterns
          </button>
        </div>
        {copied ? (
          <div style={{ marginTop: 8 }}>
            <Message tone="ok">Patterns copied.</Message>
          </div>
        ) : null}
        {copyFailed ? (
          <div style={{ marginTop: 8 }}>
            <Message tone="err" alert>
              Could not copy. Select the text and copy it manually.
            </Message>
          </div>
        ) : null}
      </div>
    </>
  )
}
