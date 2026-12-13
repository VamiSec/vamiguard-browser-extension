import { beforeEach, describe, expect, it } from "vitest"

import { runPipeline } from "../src/redactor/layers/pipeline"
import { resetState } from "./helpers"
import "./fakeModel" // Layer 2 without the real model

// The pipeline: Layer 1, then Layer 2 (a fake model, tests/fakeModel.ts) in Enhanced mode.

const TEXT =
  "Hi, I'm Jean Dupont from Acme Corp, I live at 12 rue de la Paix. " +
  "Email jean.dupont@acme.com"

const summary = async (mode: "regex" | "enhanced") =>
  (await runPipeline(TEXT, mode)).map((f) => `${f.layer} ${f.types[0].type} ${f.value}`)

describe("runPipeline", () => {
  beforeEach(() => resetState())

  it("Regex only: Layer 1 alone", async () => {
    expect(await summary("regex")).toEqual(["1 EMAIL jean.dupont@acme.com"])
  })

  it("Enhanced: Layer 1, then Layer 2 adds names, organisations and addresses", async () => {
    expect(await summary("enhanced")).toEqual([
      "1 EMAIL jean.dupont@acme.com",
      "2 PERSON Jean Dupont",
      "2 ORGANIZATION Acme Corp",
      "2 ADDRESS 12 rue de la Paix"
    ])
  })

  it("Layer 2 keeps every type with its score, best first", async () => {
    const address = (await runPipeline(TEXT, "enhanced")).find(
      (f) => f.value === "12 rue de la Paix"
    )
    expect(address?.types).toEqual([
      { type: "ADDRESS", score: 0.45 },
      { type: "PERSON", score: 0.4 }
    ])
  })

  it("value is always the text between start and end", async () => {
    for (const f of await runPipeline(TEXT, "enhanced")) {
      expect(TEXT.slice(f.start, f.end)).toBe(f.value)
    }
  })

  it("uses the mode from the settings when none is given", async () => {
    resetState({ protectionMode: "enhanced" })
    expect(await runPipeline("Amira Bello")).toHaveLength(1)
  })
})
