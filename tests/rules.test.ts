import { beforeEach, describe, expect, it } from "vitest"

import { scan } from "../src/redactor/layers/rules/scan"
import { mappingByOriginal } from "../src/redactor/state"
import { resetState } from "./helpers"

// Layer 1: scan() reports what it finds and where, and changes nothing.

const types = (text: string) => scan(text).map((f) => f.types[0].type)

describe("scan (Layer 1)", () => {
  beforeEach(() => resetState())

  it("finds one email at the right place", () => {
    const text = "my email is john@acme.com"
    expect(scan(text)).toEqual([
      {
        start: 12,
        end: 25,
        value: "john@acme.com",
        layer: 1,
        types: [{ type: "EMAIL", score: 1 }]
      }
    ])
  })

  it("value is always the text between start and end", () => {
    const text =
      "Email jean.dupont@acme.com, IBAN FR76 3000 6000 0112 3456 7890 189, " +
      "or call +33 6 12 34 56 78. Authorization: Bearer Ab12Cd34Ef56Gh78Ij90Kl"
    const findings = scan(text)
    expect(findings).toHaveLength(4)
    for (const f of findings) expect(text.slice(f.start, f.end)).toBe(f.value)
  })

  it("creates no placeholders", () => {
    scan("john@acme.com, call +33 6 12 34 56 78")
    expect(mappingByOriginal.size).toBe(0)
  })

  it("finds nothing in a text with nothing sensitive", () => {
    expect(scan("hello, how are you?")).toEqual([])
  })

  it("skips detectors switched off in the popup", () => {
    resetState({ redactEmailsEnabled: false })
    expect(scan("my email is john@acme.com")).toEqual([])
  })

  it("hides a quoted password with its quotes", () => {
    expect(scan("password = 'hunter22'")[0].value).toBe("'hunter22'")
  })

  it("hides a quote that is part of the password", () => {
    expect(scan("pwd: abc'")[0].value).toBe("abc'")
  })

  // A value found earlier counts as ONE word for the nearby-word checks, like
  // the old <CC_1> placeholder did, so the result is the same as before.
  it("a card counts as one word: 'call' is still seen before the number", () => {
    expect(types("call me: 4111 1111 1111 1111 234-56-7891")).toEqual([
      "CC",
      "PHONE"
    ])
  })

  it("a card counts as one word: 'ssn' is still seen before the number", () => {
    expect(types("my ssn: 4111 1111 1111 1111 call 234-56-7891")).toEqual([
      "CC",
      "SSN"
    ])
  })
})
