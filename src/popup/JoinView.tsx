import React, { useState } from "react"

import { joinCompany, type ItConfig } from "../shared/policy"
import type { ManagedState } from "../shared/types"
import { Message, SubHeader, ViewTitle } from "./ui"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// "Join your company": the employee types the company code (from the admin's
// Enrolment screen) and their work email. Then the company policy applies.
// Installed by IT (Intune) without an email: the code is filled in and fixed.
export const JoinView: React.FC<{
  it: ItConfig
  onBack: () => void
  onJoined: (state: ManagedState) => void
}> = ({ it, onBack, onJoined }) => {
  const fromIt = Boolean(it.companyCode)
  const [code, setCode] = useState(it.companyCode ?? "")
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return setError("Enter your company code.")
    if (!EMAIL.test(email.trim())) return setError("Enter your work email.")
    setBusy(true)
    setError(null)
    try {
      onJoined(
        await joinCompany(code, email, fromIt ? { serverUrl: it.serverUrl, installedByIt: true, deviceName: it.deviceName?.trim() } : {})
      )
    } catch (err: any) {
      setError(err?.message || "Could not join.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SubHeader onBack={onBack} backLabel="Back" />
      <form className="view-body" onSubmit={submit} noValidate>
        <ViewTitle>Join your company</ViewTitle>
        <p className="lede">
          {fromIt
            ? "Your IT team set VamiGuard up for your company. Enter your work email to finish."
            : "Your IT team gives you a company code. Its rules then replace yours."}
        </p>

        <div className="field">
          <label htmlFor="join-code">Company code</label>
          <input
            id="join-code"
            className="input"
            value={code}
            readOnly={fromIt}
            autoComplete="off"
            placeholder="e.g. 1SG-7KQ2-X9"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>

        <div className="field">
          <label htmlFor="join-email">Work email</label>
          <input
            id="join-email"
            className="input"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="name@company.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        {error ? (
          <Message tone="err" alert>
            {error}
          </Message>
        ) : null}

        <div className="btn-row">
          <button type="button" className="btn" onClick={onBack}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "Joining…" : "Join"}
          </button>
        </div>
      </form>
    </>
  )
}
