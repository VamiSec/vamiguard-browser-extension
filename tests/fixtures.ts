// Characterization fixtures: they record what the redactor does TODAY, so a
// restructure that changes behaviour by accident makes a test fail.
//
// `expected` is the redacted text. `counts` lists the non-zero report counts
// (the numbers that trigger the alert); every count not listed must be 0.
// A fixture marked "CURRENT BEHAVIOUR" pins something that looks wrong - fix it
// in its own ticket and update the fixture there, not as a side effect.

import type { DetectionReport } from "../src/redactor/redaction/redactText"
import type { Prefs } from "./helpers"

export interface Fixture {
  name: string
  input: string
  expected: string
  counts?: Partial<DetectionReport>
  prefs?: Partial<Prefs>
}

// Fake secrets, built from repeated chunks so they are obviously not real
// credentials (and don't trip secret scanners on push).
const FAKE_OPENAI = "sk-" + "Ab12Cd34Ef56".repeat(2)
const FAKE_ANTHROPIC = "sk-ant-api03-" + "Ab12Cd34Ef56"
const FAKE_GITHUB = "ghp_" + "Ab12Cd34Ef".repeat(3) + "Gh12Ij"
const FAKE_AWS = "AKIAIOSFODNN7EXAMPLE" // AWS's own documentation example
const FAKE_JWT =
  "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0." + "dBjftJeZ4CVPmB92K27uhb"
const FAKE_BEARER = "Ab12Cd34Ef56Gh78Ij90Kl"
const FAKE_HIGH_ENTROPY = "Zq8Xw7Vc6Bn5Mm4Ll3Kk2Jj1Hh0Gg9Ff8"

// ─── Phone vs SSN vs IP ──────────────────────────────────────────────────────
// The same digits mean different things depending on the words before them
// (layers/rules/context.ts). These pin who wins each ambiguous case.

export const phoneSsnIpFixtures: Fixture[] = [
  {
    name: "international phone number",
    input: "call me at +33 6 12 34 56 78",
    expected: "call me at <PHONE_1>",
    counts: { phoneCount: 1 }
  },
  {
    name: "US phone number with a phone keyword",
    input: "my phone is 555-123-4567",
    expected: "my phone is <PHONE_1>",
    counts: { phoneCount: 1 }
  },
  {
    name: "SSN-shaped number next to 'ssn' is an SSN",
    input: "my ssn: 219-09-9999",
    expected: "my ssn: <SSN_1>",
    counts: { ssnCount: 1 }
  },
  {
    name: "SSN-shaped number next to 'call' is a phone",
    input: "call 219-09-9999",
    expected: "call <PHONE_1>",
    // The report still counts the SSN regex hit: it doesn't look at context.
    counts: { ssnCount: 1, phoneCount: 1 }
  },
  {
    name: "SSN-shaped number with no keyword goes to the SSN detector",
    input: "ref 219-09-9999",
    expected: "ref <SSN_1>",
    counts: { ssnCount: 1 }
  },
  {
    name: "SSN-shaped number with no keyword becomes a phone when SSN is off",
    input: "ref 219-09-9999",
    expected: "ref <PHONE_1>",
    counts: { phoneCount: 1 },
    prefs: { redactSsnEnabled: false }
  },
  {
    name: "well-known fake SSN 123-45-6789 is left alone",
    input: "123-45-6789 is the example",
    expected: "123-45-6789 is the example"
  },
  {
    name: "IP next to 'server' is an IP",
    input: "server 10.0.4.17",
    expected: "server <IPV4_1>",
    counts: { ipv4Count: 1 }
  },
  {
    name: "IP with no keyword goes to the IP detector",
    input: "ref 10.0.4.17",
    expected: "ref <IPV4_1>",
    counts: { ipv4Count: 1 }
  },
  {
    // CURRENT BEHAVIOUR (likely a gap): the IP detector defers to the phone
    // keyword, but the phone regex needs 7+ digits, so nothing redacts it.
    name: "IP next to 'call' is not redacted by anyone",
    input: "call 10.0.4.17",
    expected: "call 10.0.4.17",
    counts: { ipv4Count: 1 }
  },
  {
    name: "loopback address is not sensitive",
    input: "localhost is 127.0.0.1",
    expected: "localhost is 127.0.0.1"
  }
]

// ─── Credit cards (Luhn) ─────────────────────────────────────────────────────

export const cardFixtures: Fixture[] = [
  {
    name: "Luhn-valid test card with spaces",
    input: "card 4111 1111 1111 1111",
    expected: "card <CC_1>",
    counts: { ccCount: 1 }
  },
  {
    name: "Luhn-valid test card with dashes",
    input: "card 4111-1111-1111-1111",
    expected: "card <CC_1>",
    counts: { ccCount: 1 }
  },
  {
    name: "16 digits that fail Luhn are left alone",
    input: "order 1234 5678 9012 3456",
    expected: "order 1234 5678 9012 3456"
  }
]

// ─── Token formats ───────────────────────────────────────────────────────────

export const tokenFixtures: Fixture[] = [
  {
    name: "OpenAI key",
    input: `key ${FAKE_OPENAI}`,
    expected: "key <TOKEN_1>",
    counts: { tokenCount: 1 }
  },
  {
    name: "Anthropic key",
    input: `key ${FAKE_ANTHROPIC}`,
    expected: "key <TOKEN_1>",
    counts: { tokenCount: 1 }
  },
  {
    name: "GitHub personal access token",
    input: `gh ${FAKE_GITHUB}`,
    expected: "gh <TOKEN_1>",
    counts: { tokenCount: 1, highEntropyCount: 1 }
  },
  {
    name: "AWS access key id",
    input: `aws ${FAKE_AWS}`,
    expected: "aws <TOKEN_1>",
    counts: { tokenCount: 1 }
  },
  {
    name: "JWT",
    input: `jwt ${FAKE_JWT}`,
    expected: "jwt <TOKEN_1>",
    counts: { tokenCount: 1, highEntropyCount: 1 }
  },
  {
    name: "Bearer header keeps the word 'Bearer'",
    input: `Authorization: Bearer ${FAKE_BEARER}`,
    expected: "Authorization: Bearer <TOKEN_1>",
    counts: { tokenCount: 1 }
  },
  {
    name: "labelled value 'api_key = ...' keeps the label",
    input: "api_key = Zx98Yw76Vu54",
    expected: "api_key = <TOKEN_1>",
    counts: { tokenCount: 1 }
  },
  {
    name: "unlabelled high-entropy string is caught by the catch-all",
    input: `secret value ${FAKE_HIGH_ENTROPY}`,
    expected: "secret value <TOKEN_1>",
    counts: { highEntropyCount: 1 }
  },
  {
    // CURRENT BEHAVIOUR: '#' is outside the high-entropy alphabet, so the
    // characters before it stay visible.
    name: "high-entropy string containing '#' is only partly redacted",
    input: "here is xK9#mQ2vL8pR4tN7wB3cF6hJ1sD5gA0zE",
    expected: "here is xK9#<TOKEN_1>",
    counts: { highEntropyCount: 1 }
  },
  {
    name: "plain sentence is untouched",
    input: "Please summarise this meeting for the team tomorrow.",
    expected: "Please summarise this meeting for the team tomorrow."
  },
  {
    name: "file path is untouched",
    input: "see /usr/local/lib/node_modules/some-package/dist/index.js",
    expected: "see /usr/local/lib/node_modules/some-package/dist/index.js"
  },
  {
    name: "version number is untouched",
    input: "version 1.2.3 released",
    expected: "version 1.2.3 released"
  }
]

// ─── National packs (FR, DE, US, IBAN) ───────────────────────────────────────
// These run before cards, phones and passports, which used to grab them
// (NIR -> <PHONE_1>, SIRET -> <CC_1>, half an IBAN -> <PHONE_1>).

export const nationalFixtures: Fixture[] = [
  {
    name: "French NIR, SIRET and IBAN get their own placeholders",
    input:
      "Mon NIR est 1 51 02 46 102 043 25, SIRET 73282932000074, IBAN FR76 3000 6000 0112 3456 7890 189",
    expected: "Mon NIR est <FR_NIR_1>, SIRET <FR_SIRET_1>, IBAN <IBAN_1>",
    // The report counts each detector on the original text, so the phone and
    // card counters also see these numbers (only the alert uses counts).
    counts: { nationalCount: 3, phoneCount: 3, ccCount: 1 }
  },
  {
    name: "German tax ID and VAT number",
    input: "Steuer-ID 86095742719, USt-IdNr DE136695976",
    expected: "Steuer-ID <DE_TAX_ID_1>, USt-IdNr <DE_VAT_1>",
    counts: { nationalCount: 2, phoneCount: 1, passportCount: 1 }
  },
  {
    name: "US EIN and routing number",
    input: "EIN 12-3456789, routing number 021000021",
    expected: "EIN <US_EIN_1>, routing number <US_ROUTING_1>",
    counts: { nationalCount: 2, phoneCount: 2 }
  },
  {
    name: "two IBANs are numbered in reading order",
    input: "IBAN FR7630006000011234567890189 et DE89370400440532013000",
    expected: "IBAN <IBAN_1> et <IBAN_2>",
    counts: { nationalCount: 2 }
  },
  {
    name: "SIRET without its keyword falls back to the card detector",
    input: "ref 732 829 320 00074",
    expected: "ref <CC_1>",
    counts: { ccCount: 1, phoneCount: 1 }
  },
  {
    name: "Arabic sentence: Tunisian CIN and Moroccan RIB",
    input: "رقم بطاقة التعريف 05123456 والحساب 001 810 00 780 002 011 062 02 21",
    expected: "رقم بطاقة التعريف <TN_CIN_1> والحساب <MA_RIB_1>",
    counts: { nationalCount: 2, phoneCount: 2 }
  },
  {
    name: "Emirates ID and Saudi Iqama",
    input: "Emirates ID 784-1990-1234567-6, Iqama 2345678904",
    expected: "Emirates ID <AE_EMIRATES_ID_1>, Iqama <SA_NATIONAL_ID_1>",
    counts: { nationalCount: 2, phoneCount: 2 }
  },
  {
    name: "NIR is a phone when France is not ticked",
    input: "NIR 1 51 02 46 102 043 25",
    expected: "NIR <PHONE_1>",
    counts: { phoneCount: 1 },
    prefs: { nationalCountries: ["DE"] }
  }
]
