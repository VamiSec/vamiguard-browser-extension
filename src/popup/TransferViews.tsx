import React, { useRef, useState } from "react"

import { newRuleId, validateRule } from "../shared/rules"
import type { CustomRule } from "../shared/types"
import { IconAlert, IconDownload, IconFile, IconUpload } from "./icons"
import { Checkbox, Message, SubHeader, ViewTitle } from "./ui"

const KIND_LABEL: Record<CustomRule["kind"], string> = {
  text: "Exact text",
  regex: "Regular expression"
}
const MAX_BYTES = 256 * 1024
const MAX_RULES = 200

type Status = "ready" | "invalid" | "duplicate"
interface Candidate {
  rule: CustomRule
  status: Status
  detail?: string
}

// Accepts the new format ({ rules: [...] }) and the old one
// ({ customPatterns, customRegexPatterns }). Throws on anything else.
const parseImport = (text: string, existing: CustomRule[]): Candidate[] => {
  const data = JSON.parse(text)
  if (!data || typeof data !== "object") throw new Error("shape")

  let raw: { name?: unknown; kind?: unknown; pattern?: unknown; enabled?: unknown }[]
  if (Array.isArray(data.rules)) {
    raw = data.rules
  } else if (
    Array.isArray(data.customPatterns) ||
    Array.isArray(data.customRegexPatterns)
  ) {
    raw = [
      ...(data.customPatterns ?? []).map((pattern: unknown) => ({ kind: "text", pattern })),
      ...(data.customRegexPatterns ?? []).map((pattern: unknown) => ({ kind: "regex", pattern }))
    ]
  } else {
    throw new Error("shape")
  }
  if (raw.length === 0 || raw.length > MAX_RULES) throw new Error("size")

  const seen = new Set(existing.map((r) => `${r.kind}:${r.pattern.trim()}`))
  return raw.map((item) => {
    const kind = item?.kind === "text" || item?.kind === "regex" ? item.kind : null
    const pattern = typeof item?.pattern === "string" ? item.pattern.trim() : ""
    const name =
      typeof item?.name === "string" && item.name.trim() ? item.name.trim().slice(0, 60) : pattern
    const rule: CustomRule = {
      id: newRuleId(),
      name: name || "Untitled rule",
      kind: kind ?? "text",
      pattern,
      enabled: item?.enabled !== false
    }
    if (!kind) return { rule, status: "invalid", detail: "Unknown rule type" }
    const error = validateRule(rule)
    if (error) return { rule, status: "invalid", detail: "Invalid pattern" }
    const key = `${kind}:${pattern}`
    if (seen.has(key)) return { rule, status: "duplicate", detail: "Already exists" }
    seen.add(key)
    return { rule, status: "ready" }
  })
}

const STATUS_TEXT: Record<Status, { tone: "ok" | "warn" | "err"; text: string }> = {
  ready: { tone: "ok", text: "Ready" },
  duplicate: { tone: "warn", text: "Already exists, skipped" },
  invalid: { tone: "err", text: "Invalid" }
}

// ---------- import ----------
export const ImportView: React.FC<{
  rules: CustomRule[]
  onBack: () => void
  onImport: (rules: CustomRule[]) => void
}> = ({ rules, onBack, onImport }) => {
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [items, setItems] = useState<Candidate[] | null>(null)
  const [failed, setFailed] = useState(false)

  const choose = () => input.current?.click()

  const onFile = (file: File | undefined) => {
    if (!file) return
    setFailed(false)
    if (file.size > MAX_BYTES) {
      setItems(null)
      setFailed(true)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      try {
        setItems(parseImport(String(reader.result ?? ""), rules))
        setFileName(file.name)
      } catch {
        setItems(null)
        setFileName(null)
        setFailed(true)
      }
    }
    reader.onerror = () => {
      setItems(null)
      setFailed(true)
    }
    reader.readAsText(file)
  }

  const ready = (items ?? []).filter((i) => i.status === "ready")

  return (
    <>
      <SubHeader onBack={onBack} backLabel="Back to custom rules" />
      <div className="view-body">
        <ViewTitle>Import rules</ViewTitle>
        <p className="lede">Choose a JSON file to import custom rules.</p>

        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            onFile(e.target.files?.[0])
            e.currentTarget.value = ""
          }}
        />

        {failed ? (
          <div className="banner" role="alert">
            <IconAlert />
            <p>Could not import this file. Choose a valid rules file.</p>
            <button type="button" className="btn" onClick={choose}>
              Try another file
            </button>
          </div>
        ) : null}

        {items ? (
          <>
            <div className="file-card">
              <IconFile className="ico" />
              <div className="grow">
                <strong>{fileName}</strong>
                <span className="hint" style={{ margin: 0 }}>
                  {ready.length} {ready.length === 1 ? "rule" : "rules"} ready to import
                </span>
              </div>
              <button type="button" className="btn" onClick={choose}>
                Change
              </button>
            </div>
            <h3 className="section-label">Rules in this file</h3>
            <ul className="rows scroll" style={{ maxHeight: 200 }}>
              {items.map((item) => {
                const s = STATUS_TEXT[item.status]
                return (
                  <li key={item.rule.id}>
                    <div className="grow">
                      <strong style={{ fontWeight: 600 }}>{item.rule.name}</strong>
                      <span className="sub">{KIND_LABEL[item.rule.kind]}</span>
                    </div>
                    <Message tone={s.tone}>{item.detail ?? s.text}</Message>
                  </li>
                )
              })}
            </ul>
            <p className="hint">Existing rules will be kept.</p>
            <div className="btn-stack">
              <button
                type="button"
                className="btn primary block"
                disabled={ready.length === 0}
                onClick={() => onImport(ready.map((i) => i.rule))}>
                <IconDownload />
                Import {ready.length} {ready.length === 1 ? "rule" : "rules"}
              </button>
              <button type="button" className="btn block" onClick={onBack}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <div className="btn-stack" style={{ marginTop: 0 }}>
            {failed ? null : (
              <button type="button" className="btn primary block" onClick={choose}>
                <IconUpload />
                Choose file
              </button>
            )}
            <button type="button" className="btn block" onClick={onBack}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </>
  )
}

// ---------- export ----------
export const ExportView: React.FC<{
  rules: CustomRule[]
  onBack: () => void
}> = ({ rules, onBack }) => {
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(rules.map((r) => r.id))
  )
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState(false)

  const toggle = (id: string, on: boolean) => {
    setDone(null)
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const doExport = () => {
    const chosen = rules.filter((r) => selected.has(r.id))
    try {
      const payload = {
        version: 1,
        rules: chosen.map(({ name, kind, pattern, enabled }) => ({
          name,
          kind,
          pattern,
          enabled
        }))
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json"
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "custom-rules.json"
      link.click()
      URL.revokeObjectURL(url)
      setError(false)
      setDone(chosen.length)
    } catch {
      setDone(null)
      setError(true)
    }
  }

  return (
    <>
      <SubHeader onBack={onBack} backLabel="Back to custom rules" />
      <div className="view-body">
        <ViewTitle>Export rules</ViewTitle>
        <p className="lede">Export your custom rules to a JSON file.</p>
        <h3 className="section-label" style={{ marginTop: 0 }}>
          Rules to export
        </h3>
        <ul className="rows scroll" style={{ maxHeight: 200 }}>
          {rules.map((rule) => (
            <li key={rule.id}>
              <label className="row-check">
                <Checkbox
                  label={rule.name}
                  checked={selected.has(rule.id)}
                  onChange={(on) => toggle(rule.id, on)}
                />
                <span className="grow">
                  <strong style={{ fontWeight: 600 }}>{rule.name}</strong>
                  <span className="sub">{KIND_LABEL[rule.kind]}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="hint">File: custom-rules.json. Exports rule definitions only.</p>
        {done !== null ? (
          <div style={{ marginTop: 8 }}>
            <Message tone="ok">
              Exported {done} {done === 1 ? "rule" : "rules"}.
            </Message>
          </div>
        ) : null}
        {error ? (
          <div style={{ marginTop: 8 }}>
            <Message tone="err" alert>
              Could not create the file. Try again.
            </Message>
          </div>
        ) : null}
        <div className="btn-stack">
          <button
            type="button"
            className="btn primary block"
            disabled={selected.size === 0}
            onClick={doExport}>
            <IconUpload />
            Export {selected.size} {selected.size === 1 ? "rule" : "rules"}
          </button>
          <button type="button" className="btn block" onClick={onBack}>
            {done !== null ? "Done" : "Cancel"}
          </button>
        </div>
      </div>
    </>
  )
}
