// ROLE: scan one attached file with the SAME detectors as the prompt and
// summarise what was found, e.g. ["2 × IBAN", "1 × email address"].
// No page access: the DOM side is files/interceptUploads.ts.

import { findNationalMatches } from "../layers/rules/national"
import { buildReport, type DetectionReport } from "../redaction/redactText"
import { prefs } from "../state"
import { extractText } from "./extractText"

export const SCAN_TIMEOUT_MS = 5000

export type ScanResult =
  | { kind: "clean" }
  | { kind: "found"; findings: string[] }
  | { kind: "unreadable"; reason: string }

const LABELS: Partial<Record<keyof DetectionReport, string>> = {
  emailCount: "email address",
  phoneCount: "phone number",
  ccCount: "card number",
  passwordCount: "password",
  tokenCount: "API key / token",
  customCount: "custom pattern",
  ssnCount: "SSN",
  ipv4Count: "IP address",
  passportCount: "passport number",
  highEntropyCount: "secret-looking string"
  // nationalCount: listed per type below (IBAN, FR_NIR, ...)
}

// What the detectors find in `text`, one line per kind.
export const summarise = (text: string): string[] => {
  // National numbers first, as in redaction: blank them out so the generic
  // detectors don't count the same digits again (an IBAN's tail as a phone).
  const national = new Map<string, number>()
  let rest = text
  for (const m of findNationalMatches(text, prefs.nationalCountries).reverse()) {
    national.set(m.type, (national.get(m.type) ?? 0) + 1)
    rest = rest.slice(0, m.start) + " ".repeat(m.end - m.start) + rest.slice(m.end)
  }

  const report = buildReport(rest)
  const lines = Object.entries(LABELS)
    .filter(([key]) => report[key as keyof DetectionReport] > 0)
    .map(([key, label]) => `${report[key as keyof DetectionReport]} × ${label}`)
  for (const [type, n] of [...national].reverse()) lines.push(`${n} × ${type}`)
  return lines
}

const timeout = () =>
  new Promise<ScanResult>((resolve) =>
    setTimeout(() => resolve({ kind: "unreadable", reason: "took too long to check" }), SCAN_TIMEOUT_MS)
  )

export const scanFile = (file: File): Promise<ScanResult> =>
  Promise.race([
    extractText(file).then((x): ScanResult => {
      if (x.kind === "unreadable") return x
      const findings = summarise(x.text)
      return findings.length ? { kind: "found", findings } : { kind: "clean" }
    }),
    timeout()
  ])
