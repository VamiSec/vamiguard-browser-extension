// What happens AFTER a national number is found: placeholders are reused,
// survive a second redaction, and restore to the original value. Plus a
// sanity check on every pack entry, so a mistake in a future country pack
// fails here instead of silently in the browser.

import { beforeEach, describe, expect, it, vi } from "vitest"

import { PLACEHOLDER_REGEX, PLACEHOLDER_TYPES } from "../src/redactor/config"
import { ALL_DETECTORS } from "../src/redactor/layers/rules/national"
import { CHECKS } from "../src/redactor/layers/rules/national/checks"
import { COUNTRIES, NATIONAL_TYPES } from "../src/redactor/layers/rules/national/types"
import { redactTextWithReport } from "../src/redactor/redaction/redactText"
import { canRestore, restoreText } from "../src/redactor/layers/decision/restore"
import { counters } from "../src/redactor/state"
import { resetState } from "./helpers"

const NIR = "1 51 02 46 102 043 25"
const IBAN_FR = "FR7630006000011234567890189"
const IBAN_DE = "DE89370400440532013000"

const redact = (text: string) => redactTextWithReport(text).redacted

beforeEach(() => {
  resetState()
  // The redactor logs every input; keep the test output readable.
  vi.spyOn(console, "log").mockImplementation(() => {})
})

describe("restore: the AI reply shows the real values again", () => {
  it("restores a national placeholder used in the reply", () => {
    expect(redact(`Mon NIR est ${NIR}`)).toBe("Mon NIR est <FR_NIR_1>")
    expect(restoreText("Votre NIR <FR_NIR_1> est enregistré.")).toBe(
      `Votre NIR ${NIR} est enregistré.`
    )
  })

  it("restores a number typed in Arabic digits exactly as typed", () => {
    expect(redact("رقم بطاقة التعريف ٠٥١٢٣٤٥٦")).toBe("رقم بطاقة التعريف <TN_CIN_1>")
    expect(restoreText("الرقم <TN_CIN_1> صحيح")).toBe("الرقم ٠٥١٢٣٤٥٦ صحيح")
  })

  it("restores a placeholder the AI glued to other text", () => {
    redact(`IBAN ${IBAN_FR}`)
    expect(restoreText("voir<IBAN_1>.", true)).toBe(`voir ${IBAN_FR} .`)
  })
})

describe("placeholders are reused", () => {
  it("gives the same number the same placeholder", () => {
    expect(redact(`IBAN ${IBAN_FR}, je répète ${IBAN_FR}`)).toBe(
      "IBAN <IBAN_1>, je répète <IBAN_1>"
    )
  })
})

describe("redacting twice", () => {
  it("leaves existing national placeholders alone", () => {
    const once = redact("SIRET 73282932000074")
    expect(once).toBe("SIRET <FR_SIRET_1>")
    expect(redact(once)).toBe(once)
  })

  it("continues the numbering for a new number", () => {
    expect(redact(`IBAN ${IBAN_FR}`)).toBe("IBAN <IBAN_1>")
    expect(redact(`IBAN <IBAN_1> et ${IBAN_DE}`)).toBe("IBAN <IBAN_1> et <IBAN_2>")
  })
})

describe("canRestore with national placeholders", () => {
  it("allows Restore All while every placeholder is still in the prompt", () => {
    expect(canRestore("NIR <FR_NIR_1> merci", "NIR <FR_NIR_1>")).toBe(true)
  })

  it("refuses when the user deleted a placeholder", () => {
    expect(canRestore("IBAN supprimé", "IBAN <IBAN_1>")).toBe(false)
  })
})

describe("pack sanity: every detector is wired correctly", () => {
  it.each(ALL_DETECTORS.map((d, i) => [`${i} ${d.type}`, d] as const))(
    "%s",
    (_, detector) => {
      // matchAll() needs the /g flag.
      expect(detector.pattern.flags).toContain("g")
      // The check it names exists...
      if (detector.check) expect(CHECKS).toHaveProperty(detector.check)
      // ...and with no check at all, only a keyword can confirm the number.
      else expect(detector.keywordRequired).toBe(true)
      expect(detector.keywords.length).toBeGreaterThan(0)
      expect([...COUNTRIES, "ALL"]).toContain(detector.country)
      // Its placeholder is registered, numbered and recognised on restore.
      expect(NATIONAL_TYPES).toContain(detector.type)
      expect(PLACEHOLDER_TYPES).toContain(detector.type)
      expect(counters[detector.type]).toBe(0)
      expect(new RegExp(PLACEHOLDER_REGEX.source).test(`<${detector.type}_1>`)).toBe(true)
    }
  )

  it("every placeholder name is used by at least one detector", () => {
    const used = new Set(ALL_DETECTORS.map((d) => d.type))
    expect(NATIONAL_TYPES.filter((t) => !used.has(t))).toEqual([])
  })

  it("every country has at least one detector", () => {
    const countries = new Set(ALL_DETECTORS.map((d) => d.country))
    expect(COUNTRIES.filter((c) => !countries.has(c))).toEqual([])
  })
})
