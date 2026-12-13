import React from "react"

import {
  BEARER_TOKEN_REGEX,
  CC_REGEX,
  EMAIL_REGEX,
  IPV4_REGEX,
  PASSPORT_REGEX,
  PASSWORD_VALUE_REGEX,
  PHONE_REGEX,
  SSN_REGEX,
  TOKEN_REGEXES,
  TOKEN_VALUE_REGEX
} from "../redactor/layers/rules/patterns"
import type { Settings } from "../shared/types"
import {
  IconCard,
  IconCode,
  IconGlobe,
  IconLock,
  IconMail,
  IconPassport,
  IconPhone,
  IconUser
} from "./icons"

type ToggleKey =
  | "redactEmails"
  | "redactPhones"
  | "redactCreditCards"
  | "redactSsn"
  | "redactIpv4"
  | "redactPassport"
  | "redactPasswords"
  | "redactTokens"

export interface Category {
  key: ToggleKey & keyof Settings
  short: string // label in the compact grid
  long: string // label in the built-in rules list
  Icon: (props: React.SVGProps<SVGSVGElement>) => JSX.Element
  patterns: { label: string; source: string }[]
}

const TOKEN_LABELS = [
  "JWT",
  "AWS access key",
  "Google API key",
  "Long hex string",
  "OpenAI key",
  "Anthropic key",
  "GitHub token",
  "GitHub fine-grained token",
  "GitLab token",
  "Slack token",
  "SendGrid key",
  "Stripe key",
  "Twilio key",
  "npm token",
  "Dropbox token",
  "Telegram bot token",
  "DigitalOcean token",
  "Private key block",
  "Private key header"
]

// Row-major order of the 2x4 grid on the main screen. Patterns come straight
// from the detectors, so what the popup shows is what actually runs.
export const CATEGORIES: Category[] = [
  {
    key: "redactEmails",
    short: "Email",
    long: "Email addresses",
    Icon: IconMail,
    patterns: [{ label: "Email address", source: EMAIL_REGEX.source }]
  },
  {
    key: "redactPhones",
    short: "Phone",
    long: "Phone numbers",
    Icon: IconPhone,
    patterns: [{ label: "Phone number", source: PHONE_REGEX.source }]
  },
  {
    key: "redactCreditCards",
    short: "Credit cards",
    long: "Credit cards",
    Icon: IconCard,
    patterns: [{ label: "Card number (13-19 digits)", source: CC_REGEX.source }]
  },
  {
    key: "redactSsn",
    short: "SSNs",
    long: "SSNs",
    Icon: IconUser,
    patterns: [{ label: "US Social Security Number", source: SSN_REGEX.source }]
  },
  {
    key: "redactIpv4",
    short: "IP addresses",
    long: "IP addresses",
    Icon: IconGlobe,
    patterns: [{ label: "IPv4 address", source: IPV4_REGEX.source }]
  },
  {
    key: "redactPassport",
    short: "Passports",
    long: "Passports",
    Icon: IconPassport,
    patterns: [{ label: "Passport number", source: PASSPORT_REGEX.source }]
  },
  {
    key: "redactPasswords",
    short: "Passwords",
    long: "Passwords",
    Icon: IconLock,
    patterns: [{ label: "Password value", source: PASSWORD_VALUE_REGEX.source }]
  },
  {
    key: "redactTokens",
    short: "API keys",
    long: "API keys",
    Icon: IconCode,
    patterns: [
      { label: "Labelled secret value", source: TOKEN_VALUE_REGEX.source },
      { label: "Bearer token", source: BEARER_TOKEN_REGEX.source },
      ...TOKEN_REGEXES.map((re, i) => ({
        label: TOKEN_LABELS[i] ?? `Token format ${i + 1}`,
        source: re.source
      }))
    ]
  }
]
