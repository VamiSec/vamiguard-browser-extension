import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { newRuleId, ruleSource, validateRule } from "../shared/rules"
import type { CustomRule } from "../shared/types"
import {
  IconDots,
  IconDownload,
  IconPencil,
  IconPlus,
  IconRules,
  IconTrash,
  IconUpload
} from "./icons"
import { Message, Segmented, SubHeader, Switch, ViewTitle } from "./ui"

const KIND_LABEL: Record<CustomRule["kind"], string> = {
  text: "Exact text",
  regex: "Regular expression"
}

// ---------- overflow menu (Delete) ----------
// The menu is `position: fixed` and placed from the ⋮ button, so the
// scrolling rule list can't clip it: it floats over the list, below the
// button, or above it when there is no room left at the bottom of the popup.
const MENU_GAP = 4 // px between the ⋮ button and the menu
const RuleMenu: React.FC<{ rule: CustomRule; onDelete: () => void }> = ({
  rule,
  onDelete
}) => {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const firstItem = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return
    const r = trigger.current.getBoundingClientRect()
    const h = menu.current.offsetHeight
    const below = r.bottom + MENU_GAP
    const top =
      below + h > window.innerHeight - MENU_GAP ? r.top - h - MENU_GAP : below
    setPos({ top: Math.max(MENU_GAP, top), right: window.innerWidth - r.right })
  }, [open])

  useEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    firstItem.current?.focus()
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    // The menu doesn't follow the list when it scrolls: close it instead.
    const onMove = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    document.addEventListener("scroll", onMove, true)
    window.addEventListener("resize", onMove)
    return () => {
      document.removeEventListener("mousedown", onDoc)
      document.removeEventListener("scroll", onMove, true)
      window.removeEventListener("resize", onMove)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      className="menu-wrap"
      ref={wrap}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation()
          close()
        }
      }}>
      <button
        ref={trigger}
        type="button"
        className="icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${rule.name}`}
        onClick={() => setOpen((v) => !v)}>
        <IconDots />
      </button>
      {open ? (
        <div
          ref={menu}
          className="menu"
          role="menu"
          style={
            pos
              ? { top: pos.top, right: pos.right }
              : { visibility: "hidden" } // measured first, then placed
          }>
          <button
            ref={firstItem}
            type="button"
            role="menuitem"
            className="danger-item"
            onClick={() => {
              setOpen(false)
              onDelete()
            }}>
            <IconTrash />
            Delete rule
          </button>
        </div>
      ) : null}
    </div>
  )
}

// ---------- list ----------
export const RulesView: React.FC<{
  rules: CustomRule[]
  onBack: () => void
  onToggle: (id: string, enabled: boolean) => void
  onAdd: () => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onImport: () => void
  onExport: () => void
}> = ({ rules, onBack, onToggle, onAdd, onEdit, onDelete, onImport, onExport }) => (
  <>
    <SubHeader onBack={onBack} backLabel="Back" />
    <div className="view-body">
      <ViewTitle>Custom rules</ViewTitle>
      {rules.length === 0 ? (
        <div className="empty">
          <IconRules />
          <strong>No custom rules yet</strong>
          <p>Add words or patterns to redact.</p>
          <div className="btn-stack" style={{ marginTop: 0 }}>
            <button type="button" className="btn primary block" onClick={onAdd}>
              <IconPlus />
              Add first rule
            </button>
          </div>
        </div>
      ) : (
        <>
          <ul className="rule-list">
            {rules.map((rule) => (
              <li key={rule.id} className={`rule${rule.enabled ? "" : " off"}`}>
                <div className="rule-text">
                  <div className="rule-name">{rule.name}</div>
                  <div className="rule-meta">
                    <span>{KIND_LABEL[rule.kind]}</span>
                    <span aria-hidden="true">·</span>
                    <code title={rule.pattern}>{rule.pattern}</code>
                  </div>
                </div>
                <Switch
                  label={`${rule.name} enabled`}
                  checked={rule.enabled}
                  onChange={(next) => onToggle(rule.id, next)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit ${rule.name}`}
                  onClick={() => onEdit(rule.id)}>
                  <IconPencil />
                </button>
                <RuleMenu rule={rule} onDelete={() => onDelete(rule.id)} />
              </li>
            ))}
          </ul>
          <button type="button" className="btn primary block" onClick={onAdd}>
            <IconPlus />
            Add rule
          </button>
        </>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={onImport}>
          <IconUpload />
          Import rules
        </button>
        <button
          type="button"
          className="btn"
          onClick={onExport}
          disabled={rules.length === 0}>
          <IconDownload />
          Export rules
        </button>
      </div>
    </div>
  </>
)

// ---------- editor ----------
const MAX_TEST = 300
const MAX_MATCHES = 50

export const RuleEditor: React.FC<{
  initial?: CustomRule
  rules: CustomRule[]
  onSave: (rule: CustomRule) => void
  onCancel: () => void
}> = ({ initial, rules, onSave, onCancel }) => {
  const [name, setName] = useState(initial?.name ?? "")
  const [kind, setKind] = useState<CustomRule["kind"]>(initial?.kind ?? "text")
  const [pattern, setPattern] = useState(initial?.pattern ?? "")
  const [test, setTest] = useState("")
  const [touched, setTouched] = useState(false)
  const patternRef = useRef<HTMLInputElement>(null)

  const analysis = useMemo(() => {
    const trimmed = pattern.trim()
    let error = validateRule({ kind, pattern })
    if (!error && kind === "regex" && new RegExp(ruleSource({ kind, pattern }), "g").test("")) {
      error = "Pattern matches empty text. Make it more specific."
    }
    if (
      !error &&
      rules.some(
        (r) => r.id !== initial?.id && r.kind === kind && r.pattern.trim() === trimmed
      )
    ) {
      error = "A rule with this pattern already exists."
    }
    let matches: string[] = []
    if (!error && test) {
      const re = new RegExp(ruleSource({ kind, pattern }), "g")
      matches = Array.from(test.matchAll(re), (m) => m[0]).slice(0, MAX_MATCHES)
    }
    return { error, matches }
  }, [kind, pattern, test, rules, initial?.id])

  // Stable placeholder numbers: same value -> same <CUSTOM_n>.
  const preview = useMemo(() => {
    if (analysis.error || !test || !pattern.trim()) return null
    const re = new RegExp(ruleSource({ kind, pattern }), "g")
    const ids = new Map<string, number>()
    const parts: React.ReactNode[] = []
    let last = 0
    for (const m of test.matchAll(re)) {
      const at = m.index ?? 0
      if (at > last) parts.push(test.slice(last, at))
      if (!ids.has(m[0])) ids.set(m[0], ids.size + 1)
      parts.push(
        <span className="chip" key={at}>
          {`<CUSTOM_${ids.get(m[0])}>`}
        </span>
      )
      last = at + m[0].length
    }
    if (last < test.length) parts.push(test.slice(last))
    return parts
  }, [analysis.error, kind, pattern, test])

  const showError = (touched || pattern.length > 0) && analysis.error
  const canSave = !analysis.error

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!canSave) {
      patternRef.current?.focus()
      return
    }
    onSave({
      id: initial?.id ?? newRuleId(),
      name: name.trim() || pattern.trim(),
      kind,
      pattern: pattern.trim(),
      enabled: initial?.enabled ?? true
    })
  }

  const patternLabel = kind === "text" ? "Text to match" : "Pattern"
  const count = analysis.matches.length

  return (
    <>
      <SubHeader onBack={onCancel} backLabel="Back to custom rules" />
      <form className="view-body" onSubmit={submit} noValidate>
        <ViewTitle>{initial ? "Edit rule" : "Add rule"}</ViewTitle>

        <div className="field">
          <label htmlFor="rule-name">Rule name</label>
          <input
            id="rule-name"
            className="input"
            value={name}
            maxLength={60}
            placeholder="e.g. Internal project name"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <span className="field-label">Match type</span>
          <Segmented<CustomRule["kind"]>
            full
            name="rule-kind"
            legend="Match type"
            value={kind}
            options={[
              { value: "text", label: KIND_LABEL.text },
              { value: "regex", label: KIND_LABEL.regex }
            ]}
            onChange={setKind}
          />
        </div>

        <div className="field">
          <label htmlFor="rule-pattern">{patternLabel}</label>
          <input
            id="rule-pattern"
            ref={patternRef}
            className={`input${kind === "regex" ? " mono" : ""}`}
            value={pattern}
            placeholder={kind === "text" ? "Project Cedar" : "EMP-[0-9]{4}"}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={showError ? true : undefined}
            aria-describedby="rule-pattern-note"
            onChange={(e) => setPattern(e.target.value)}
            onBlur={() => setTouched(true)}
          />
          <div id="rule-pattern-note">
            {showError ? (
              <Message tone="err" alert>
                {analysis.error}
              </Message>
            ) : (
              <p className="hint">
                {kind === "text"
                  ? "Matched exactly, including capitals."
                  : "JavaScript syntax. Useful for repeated formats."}
              </p>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="rule-test">Test text</label>
          <input
            id="rule-test"
            className="input"
            value={test}
            maxLength={MAX_TEST}
            placeholder="Paste a sample to preview"
            onChange={(e) => setTest(e.target.value)}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <span className="field-label" id="preview-label">
            Preview
          </span>
          <div
            className={`preview${preview ? "" : " idle"}`}
            role="group"
            aria-labelledby="preview-label">
            {preview ??
              (analysis.error && pattern ? "Fix the pattern to test." : "Nothing to preview yet.")}
          </div>
          {preview ? (
            <div style={{ marginTop: 4 }}>
              <Message tone={count ? "ok" : "warn"}>
                {count === 0
                  ? "No match found"
                  : `${count}${count === MAX_MATCHES ? "+" : ""} ${count === 1 ? "match" : "matches"} found`}
              </Message>
            </div>
          ) : null}
        </div>

        <div className="btn-row">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!canSave}>
            {initial ? "Save changes" : "Save rule"}
          </button>
        </div>
      </form>
    </>
  )
}

// ---------- delete confirmation ----------
export const DeleteConfirm: React.FC<{
  rule: CustomRule
  onCancel: () => void
  onConfirm: () => void
}> = ({ rule, onCancel, onConfirm }) => (
  <>
    <SubHeader onBack={onCancel} backLabel="Cancel and go back" />
    <div className="view-body">
      <ViewTitle>Delete rule?</ViewTitle>
      <p className="lede" style={{ marginBottom: 0 }}>
        Remove <strong style={{ color: "var(--text)" }}>{rule.name}</strong>?
        <br />
        This cannot be undone.
      </p>
      <div className="btn-row">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn danger" onClick={onConfirm}>
          Delete rule
        </button>
      </div>
    </div>
  </>
)
