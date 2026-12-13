import React, { useCallback, useEffect, useRef, useState } from "react"

import { applyPolicy, itConfig, lockedKeys, managedStore, refreshPolicy, type ItConfig } from "../shared/policy"
import { getCustomRules } from "../shared/rules"
import { defaultSettings, settingsStore } from "../shared/storage"
import type { CustomRule, ManagedState, Settings } from "../shared/types"
import { savedCountries } from "../redactor/layers/rules/national/types"
import { CATEGORIES } from "./builtins"
import { CountriesView } from "./CountriesView"
import { BuiltInDetail, BuiltInView } from "./InfoViews"
import { JoinView } from "./JoinView"
import { MainView } from "./MainView"
import { DeleteConfirm, RuleEditor, RulesView } from "./RulesViews"
import { ExportView, ImportView } from "./TransferViews"
import { Message } from "./ui"

import "./popup.css"

type View =
  | { name: "main" }
  | { name: "builtin" }
  | { name: "builtin-detail"; key: (typeof CATEGORIES)[number]["key"] }
  | { name: "rules" }
  | { name: "edit"; id?: string }
  | { name: "delete"; id: string }
  | { name: "import" }
  | { name: "export" }
  | { name: "countries" }
  | { name: "join" }

const systemPrefersDark = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia &&
  window.matchMedia("(prefers-color-scheme: dark)").matches

export const Popup: React.FC = () => {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const settingsRef = useRef(settings)
  const [managed, setManaged] = useState<ManagedState | null>(null)
  const [it, setIt] = useState<ItConfig>({})
  const [ready, setReady] = useState(false)
  const [stack, setStack] = useState<View[]>([{ name: "main" }])
  const [toast, setToast] = useState<string | null>(null)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const toastTimer = useRef<number>()

  const view = stack[stack.length - 1]
  const push = useCallback((next: View) => {
    setToast(null)
    setStack((s) => [...s, next])
  }, [])
  const pop = useCallback(
    (count = 1) => setStack((s) => (s.length > count ? s.slice(0, s.length - count) : [s[0]])),
    []
  )

  const flash = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }, [])

  // Always merges into the latest settings, so quick successive changes
  // (e.g. two toggles) never overwrite each other.
  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch }
    settingsRef.current = next
    setSettings(next)
    settingsStore.set(next).catch(() => null)
  }, [])

  useEffect(() => {
    settingsStore
      .get()
      .catch(() => defaultSettings)
      .then((loaded) => {
        settingsRef.current = loaded
        setSettings(loaded)
        // One-time migration of the old string lists into named rules.
        if (!Array.isArray(loaded.customRules)) {
          const rules = getCustomRules(loaded)
          if (rules.length) {
            update({ customRules: rules, customPatterns: [], customRegexPatterns: [] })
          }
        }
        setReady(true)
      })
  }, [update])

  // Joined a company: show its policy, and pick up a newer version if published.
  useEffect(() => {
    itConfig().then(setIt)
    managedStore
      .get()
      .then((state) => {
        if (!state) return
        setManaged(state)
        return refreshPolicy(state).then(setManaged)
      })
      .catch(() => null)
  }, [])

  const leaveCompany = () => {
    managedStore.set(null).catch(() => null)
    setManaged(null)
    flash("You left the company. Your own settings are back.")
  }

  // Follow the OS theme live while "System" is selected.
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)")
    if (!mq) return
    const onChange = () => setSystemDark(mq.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  const dark = settings.uiTheme === "dark" || (settings.uiTheme === "system" && systemDark)
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light")
  }, [dark])

  // Escape goes back one screen (the rule editor keeps its draft instead).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && stack.length > 1 && view.name !== "edit") pop()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [stack.length, view.name, pop])

  // `settings` stay the employee's own; the screens show them with the company
  // policy on top, and the policy's settings are locked.
  const effective = applyPolicy(settings, managed?.policy, managed?.group)
  const locked = lockedKeys(managed?.policy)
  const rules = getCustomRules(settings)
  const setRules = (next: CustomRule[]) =>
    update({ customRules: next, customPatterns: [], customRegexPatterns: [] })

  // Same rule as the content script (settings.ts), so both show/use the same countries.
  const countries = savedCountries(effective.nationalCountries, navigator.language)

  const body = (() => {
    switch (view.name) {
      case "join":
        return (
          <JoinView
            it={it}
            onBack={() => pop()}
            onJoined={(state) => {
              setManaged(state)
              flash(`Joined ${state.companyName}.`)
              pop()
            }}
          />
        )
      case "countries":
        return (
          <CountriesView
            selected={countries}
            onChange={(nationalCountries) => update({ nationalCountries })}
            onBack={() => pop()}
          />
        )
      case "builtin":
        return (
          <BuiltInView
            settings={effective}
            update={update}
            locked={locked}
            onBack={() => pop()}
            onOpen={(key) => push({ name: "builtin-detail", key })}
          />
        )
      case "builtin-detail": {
        const category = CATEGORIES.find((c) => c.key === view.key)!
        return <BuiltInDetail category={category} onBack={() => pop()} />
      }
      case "rules":
        return (
          <RulesView
            rules={rules}
            onBack={() => pop()}
            onToggle={(id, enabled) =>
              setRules(rules.map((r) => (r.id === id ? { ...r, enabled } : r)))
            }
            onAdd={() => push({ name: "edit" })}
            onEdit={(id) => push({ name: "edit", id })}
            onDelete={(id) => push({ name: "delete", id })}
            onImport={() => push({ name: "import" })}
            onExport={() => push({ name: "export" })}
          />
        )
      case "edit": {
        const initial = rules.find((r) => r.id === view.id)
        return (
          <RuleEditor
            initial={initial}
            rules={rules}
            onCancel={() => pop()}
            onSave={(rule) => {
              setRules(
                initial ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]
              )
              flash(initial ? "Changes saved." : "Rule added.")
              pop()
            }}
          />
        )
      }
      case "delete": {
        const rule = rules.find((r) => r.id === view.id)
        if (!rule) return null
        return (
          <DeleteConfirm
            rule={rule}
            onCancel={() => pop()}
            onConfirm={() => {
              setRules(rules.filter((r) => r.id !== rule.id))
              flash("Rule deleted.")
              pop()
            }}
          />
        )
      }
      case "import":
        return (
          <ImportView
            rules={rules}
            onBack={() => pop()}
            onImport={(incoming) => {
              setRules([...rules, ...incoming])
              flash(`Imported ${incoming.length} ${incoming.length === 1 ? "rule" : "rules"}.`)
              pop()
            }}
          />
        )
      case "export":
        return <ExportView rules={rules} onBack={() => pop()} />
      default:
        return (
          <MainView
            settings={effective}
            ruleCount={getCustomRules(effective).length}
            countries={countries}
            update={update}
            locked={locked}
            managed={managed}
            setUpByIt={Boolean(it.companyCode)}
            openJoin={() => push({ name: "join" })}
            leaveCompany={leaveCompany}
            openRules={() => push({ name: "rules" })}
            openBuiltIn={() => push({ name: "builtin" })}
            openCountries={() => push({ name: "countries" })}
          />
        )
    }
  })()

  return (
    <div className="vg" data-ready={ready}>
      {body}
      {toast ? (
        <div className="toast">
          <Message tone="ok">{toast}</Message>
        </div>
      ) : null}
    </div>
  )
}

export default Popup
