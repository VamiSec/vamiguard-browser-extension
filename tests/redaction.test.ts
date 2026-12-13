import { beforeEach, describe, expect, it, vi } from "vitest"

import { contextAllowsPhone } from "../src/redactor/layers/rules/context"
import { isValidLuhn } from "../src/redactor/layers/rules/validators"
import {
  redactTextWithReport,
  type DetectionReport
} from "../src/redactor/redaction/redactText"
import {
  cardFixtures,
  nationalFixtures,
  phoneSsnIpFixtures,
  tokenFixtures,
  type Fixture
} from "./fixtures"
import { resetState } from "./helpers"

const ZERO_COUNTS: DetectionReport = {
  emailCount: 0,
  phoneCount: 0,
  ccCount: 0,
  passwordCount: 0,
  tokenCount: 0,
  customCount: 0,
  ssnCount: 0,
  ipv4Count: 0,
  passportCount: 0,
  highEntropyCount: 0,
  nationalCount: 0
}

beforeEach(() => {
  resetState()
  // The redactor logs every input; keep the test output readable.
  vi.spyOn(console, "log").mockImplementation(() => {})
})

const runFixtures = (fixtures: Fixture[]) => {
  it.each(fixtures)("$name", ({ input, expected, counts, prefs }) => {
    resetState(prefs)
    const { redacted, report } = redactTextWithReport(input)
    expect(redacted).toBe(expected)
    expect(report).toEqual({ ...ZERO_COUNTS, ...counts })
  })
}

describe("redactTextWithReport: phone vs SSN vs IP", () => {
  runFixtures(phoneSsnIpFixtures)
})

describe("redactTextWithReport: credit cards", () => {
  runFixtures(cardFixtures)
})

describe("redactTextWithReport: token formats", () => {
  runFixtures(tokenFixtures)
})

describe("redactTextWithReport: national packs", () => {
  runFixtures(nationalFixtures)
})

describe("isValidLuhn", () => {
  it.each(["4111111111111111", "5555555555554444", "378282246310005"])(
    "accepts test card %s",
    (digits) => expect(isValidLuhn(digits)).toBe(true)
  )

  it.each(["1234567890123456", "4111111111111112"])(
    "rejects %s",
    (digits) => expect(isValidLuhn(digits)).toBe(false)
  )

  it("rejects non-digit characters", () => {
    expect(isValidLuhn("4111 1111 1111 1111")).toBe(false)
  })
})

describe("contextAllowsPhone", () => {
  const allows = (source: string, match: string) =>
    contextAllowsPhone(source, source.indexOf(match), match)

  it("allows a plain phone number", () => {
    expect(allows("reach me on 555-123-4567", "555-123-4567")).toBe(true)
  })

  it("rejects digits glued to letters", () => {
    expect(allows("id A12345678", "12345678")).toBe(false)
  })

  it("SSN shape: 'ssn' nearby means not a phone", () => {
    expect(allows("my ssn 219-09-9999", "219-09-9999")).toBe(false)
  })

  it("SSN shape: 'call' nearby means phone", () => {
    expect(allows("call 219-09-9999", "219-09-9999")).toBe(true)
  })

  it("SSN shape, no keyword: leaves it to the SSN detector when it is on", () => {
    expect(allows("ref 219-09-9999", "219-09-9999")).toBe(false)
  })

  it("SSN shape, no keyword: treats it as a phone when SSN detection is off", () => {
    resetState({ redactSsnEnabled: false })
    expect(allows("ref 219-09-9999", "219-09-9999")).toBe(true)
  })

  it("IP shape: 'server' nearby means not a phone", () => {
    expect(allows("server 10.0.4.17", "10.0.4.17")).toBe(false)
  })

  it("IP shape: 'call' nearby means phone", () => {
    expect(allows("call 10.0.4.17", "10.0.4.17")).toBe(true)
  })

  it("IP shape, no keyword: treats it as a phone when IP detection is off", () => {
    resetState({ redactIpv4Enabled: false })
    expect(allows("ref 10.0.4.17", "10.0.4.17")).toBe(true)
  })
})
