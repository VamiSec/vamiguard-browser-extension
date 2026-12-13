import { beforeEach, describe, expect, it } from "vitest"

import { decide, replaceFindings } from "../src/redactor/layers/decision/decide"
import type { Finding } from "../src/redactor/layers/finding"
import { runPipeline } from "../src/redactor/layers/pipeline"
import { notSensitive } from "../src/redactor/state"
import { resetState } from "./helpers"
import "./fakeModel" // Layer 2 without the real model

// Layer 3: merge, sure or not sure, then hide.

const f = (
  start: number,
  end: number,
  layer: 1 | 2,
  types: Finding["types"]
): Finding => ({ start, end, value: "x".repeat(end - start), layer, types })

describe("decide (Layer 3)", () => {
  beforeEach(() => resetState())

  it("overlap: the longer finding wins", () => {
    const short = f(0, 4, 1, [{ type: "PHONE", score: 1 }])
    const long = f(0, 10, 2, [{ type: "ADDRESS", score: 0.9 }])
    expect(decide([short, long]).map((d) => d.types[0].type)).toEqual(["ADDRESS"])
  })

  it("overlap of the same length: Layer 1 wins", () => {
    const rule = f(0, 5, 1, [{ type: "EMAIL", score: 1 }])
    const model = f(0, 5, 2, [{ type: "PERSON", score: 0.9 }])
    expect(decide([model, rule]).map((d) => d.layer)).toEqual([1])
  })

  it("keeps findings that do not overlap, in their order", () => {
    const a = f(10, 15, 1, [{ type: "EMAIL", score: 1 }])
    const b = f(0, 5, 2, [{ type: "PERSON", score: 0.9 }])
    expect(decide([a, b]).map((d) => d.start)).toEqual([10, 0])
  })

  it("Layer 1 is always sure", () => {
    expect(decide([f(0, 5, 1, [{ type: "EMAIL", score: 1 }])])[0].sure).toBe(true)
  })

  it("sure: high score, clearly ahead of the next type", () => {
    const d = decide([
      f(0, 5, 2, [
        { type: "PERSON", score: 0.91 },
        { type: "ADDRESS", score: 0.03 }
      ])
    ])
    expect(d[0].sure).toBe(true)
  })

  it("not sure: two types too close", () => {
    const d = decide([
      f(0, 5, 2, [
        { type: "ADDRESS", score: 0.45 },
        { type: "PERSON", score: 0.4 }
      ])
    ])
    expect(d[0].sure).toBe(false)
  })

  it("not sure: score too low", () => {
    expect(decide([f(0, 5, 2, [{ type: "PERSON", score: 0.5 }])])[0].sure).toBe(false)
  })
})

describe("the whole workflow: layers 1 -> 2 -> 3", () => {
  beforeEach(() => resetState())

  const TEXT =
    "Hi, I'm Jean Dupont from Acme Corp, I live at 12 rue de la Paix. " +
    "Email jean.dupont@acme.com"

  it("Enhanced: hides everything, and lists the address to check", async () => {
    const created: string[] = []
    const { redacted, review } = replaceFindings(
      TEXT,
      await runPipeline(TEXT, "enhanced"),
      created
    )
    expect(redacted).toBe(
      "Hi, I'm <PERSON_1> from <ORGANIZATION_1>, I live at <ADDRESS_1>. " +
        "Email <EMAIL_1>"
    )
    expect(created).toHaveLength(4)
    expect(review).toEqual(["<ADDRESS_1>"])
  })

  it("Regex only: only Layer 1 values are hidden", async () => {
    const { redacted, review } = replaceFindings(TEXT, await runPipeline(TEXT, "regex"))
    expect(redacted).toBe(
      "Hi, I'm Jean Dupont from Acme Corp, I live at 12 rue de la Paix. " +
        "Email <EMAIL_1>"
    )
    expect(review).toEqual([])
  })

  it("the same value twice gets the same placeholder", async () => {
    const text = "Jean Dupont called Jean Dupont"
    const { redacted } = replaceFindings(text, await runPipeline(text, "enhanced"))
    expect(redacted).toBe("<PERSON_1> called <PERSON_1>")
  })

  it("a value the user said is not sensitive is dropped", async () => {
    notSensitive.add("12 rue de la Paix")
    const decided = await runPipeline(TEXT, "enhanced")
    expect(decided.map((d) => d.value)).not.toContain("12 rue de la Paix")
    expect(decided.filter((d) => !d.sure)).toEqual([])
    expect(replaceFindings(TEXT, decided).redacted).toContain("12 rue de la Paix")
  })

  it("placeholders are not found again", async () => {
    expect(await runPipeline("Hi <PERSON_1>, mail <EMAIL_1>", "enhanced")).toEqual([])
  })
})
