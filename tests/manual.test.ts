import { beforeEach, describe, expect, it } from "vitest"

import { replaceFindings } from "../src/redactor/layers/decision/decide"
import {
  forgetRule,
  hideByHand,
  hideFound,
  isCustomValue,
  restoreOne
} from "../src/redactor/layers/decision/manual"
import { freePlaceholder } from "../src/redactor/layers/decision/placeholders"
import { runPipeline } from "../src/redactor/layers/pipeline"
import { rebuildCustomRegexes } from "../src/redactor/layers/rules/customPatterns"
import { handHidden, mappingByPlaceholder, notSensitive, prefs } from "../src/redactor/state"
import { resetState } from "./helpers"

// Select text in the prompt -> Hide: the value becomes <CUSTOM_n>.

describe("hideByHand", () => {
  beforeEach(() => resetState())

  it("hides every occurrence with the same placeholder", () => {
    const { redacted, placeholder } = hideByHand(
      "Project Falcon starts Monday. Falcon budget: 2M",
      "Falcon"
    )
    expect(placeholder).toBe("<CUSTOM_1>")
    expect(redacted).toBe("Project <CUSTOM_1> starts Monday. <CUSTOM_1> budget: 2M")
  })

  it("leaves the value alone inside a longer word", () => {
    expect(hideByHand("Falconry and Falcon", "Falcon").redacted).toBe(
      "Falconry and <CUSTOM_1>"
    )
  })

  it("never changes a placeholder", () => {
    expect(hideByHand("<EMAIL_1> and 1", "1").redacted).toBe("<EMAIL_1> and <CUSTOM_1>")
  })

  it("ignores spaces around the selection", () => {
    expect(hideByHand("hello Falcon", "  Falcon ").redacted).toBe("hello <CUSTOM_1>")
  })

  it("does nothing for an empty selection", () => {
    expect(hideByHand("hello", "   ")).toEqual({ redacted: "hello", placeholder: null })
  })

  it("a value said 'not sensitive' before is hidden again", () => {
    notSensitive.add("Falcon")
    hideByHand("Falcon", "Falcon")
    expect(notSensitive.has("Falcon")).toBe(false)
  })

  it("Redact keeps it hidden: Layer 1 finds it as CUSTOM", async () => {
    // Redact puts every placeholder back first, then runs the pipeline again
    // on the clean text: the value hidden by hand must be found again.
    const text = "Project Falcon, mail jean@acme.com"
    hideByHand(text, "Falcon")
    const { redacted } = replaceFindings(text, await runPipeline(text, "regex"))
    expect(redacted).toBe("Project <CUSTOM_1>, mail <EMAIL_1>")
  })
})

describe("restoreOne", () => {
  const TEXT = "Project <CUSTOM_1> starts Monday, about <CUSTOM_1>."

  it("puts the value back for the selected placeholder only", () => {
    expect(restoreOne(TEXT, "<CUSTOM_1>", 1, "Falcon")).toBe(
      "Project <CUSTOM_1> starts Monday, about Falcon."
    )
    expect(restoreOne(TEXT, "<CUSTOM_1>", 0, "Falcon")).toBe(
      "Project Falcon starts Monday, about <CUSTOM_1>."
    )
  })

  it("changes nothing when that occurrence does not exist", () => {
    expect(restoreOne(TEXT, "<CUSTOM_1>", 5, "Falcon")).toBe(TEXT)
    expect(restoreOne(TEXT, "<CUSTOM_2>", 0, "Falcon")).toBe(TEXT)
  })
})

// Remove rule: only for the user's own values, and placeholder numbers never clash.

describe("placeholder numbers after a rule is removed", () => {
  beforeEach(() => resetState())

  it("the freed number is taken first, then numbering goes on", () => {
    expect(hideByHand("Falcon", "Falcon").placeholder).toBe("<CUSTOM_1>")
    expect(hideByHand("Phoenix", "Phoenix").placeholder).toBe("<CUSTOM_2>")
    freePlaceholder("<CUSTOM_1>") // Remove rule on Falcon
    expect(hideByHand("Atlas", "Atlas").placeholder).toBe("<CUSTOM_1>")
    expect(hideByHand("Orion", "Orion").placeholder).toBe("<CUSTOM_3>")
  })

  it("a freed number now means the new value only", () => {
    hideByHand("Falcon", "Falcon")
    freePlaceholder("<CUSTOM_1>")
    hideByHand("Atlas", "Atlas")
    expect(mappingByPlaceholder.get("<CUSTOM_1>")).toBe("Atlas")
    // Falcon gets a number of its own if it is hidden again.
    expect(hideByHand("Falcon", "Falcon").placeholder).toBe("<CUSTOM_2>")
  })
})

describe("isCustomValue / forgetRule", () => {
  beforeEach(() => resetState())

  const addTextRule = (pattern: string) => {
    prefs.customRules = [
      ...prefs.customRules,
      { id: pattern, name: pattern, kind: "text", pattern, enabled: true }
    ]
    rebuildCustomRegexes()
  }

  it("only the user's own values can have their rule removed", () => {
    addTextRule("Phoenix")
    hideByHand("Falcon", "Falcon")
    expect(isCustomValue("Phoenix")).toBe(true) // exact-text rule
    expect(isCustomValue("Falcon")).toBe(true) // hidden by hand
    expect(isCustomValue("jean@acme.com")).toBe(false) // built-in detector
  })

  it("a regex rule is not removed from a selection", () => {
    prefs.customRules = [{ id: "r", name: "ids", kind: "regex", pattern: "ACC-\\d+", enabled: true }]
    rebuildCustomRegexes()
    expect(isCustomValue("ACC-123")).toBe(false)
  })

  it("after Remove rule, the layers no longer find the value", async () => {
    addTextRule("Phoenix")
    hideByHand("Falcon", "Falcon")
    const text = "Phoenix and Falcon, mail jean@acme.com"
    const before = (await runPipeline(text, "regex")).map((f) => f.value)
    expect(before).toEqual(expect.arrayContaining(["Phoenix", "Falcon", "jean@acme.com"]))

    forgetRule("Phoenix")
    forgetRule(" Falcon ")
    const after = (await runPipeline(text, "regex")).map((f) => f.value)
    expect(after).toEqual(["jean@acme.com"])
    expect(handHidden.has("Falcon")).toBe(false)
    expect(prefs.customRules).toEqual([])
  })

  it("keeps the other rules", () => {
    addTextRule("Phoenix")
    addTextRule("Atlas")
    forgetRule("Phoenix")
    expect(prefs.customRules.map((r) => r.pattern)).toEqual(["Atlas"])
  })
})

// Select the whole detected value -> Hide: its own type.

describe("hideFound", () => {
  beforeEach(() => resetState())

  it("hides a detected value with its own type, not CUSTOM", () => {
    const { redacted, placeholder } = hideFound(
      "mail jean@acme.com, again jean@acme.com",
      "jean@acme.com",
      "EMAIL"
    )
    expect(placeholder).toBe("<EMAIL_1>")
    expect(redacted).toBe("mail <EMAIL_1>, again <EMAIL_1>")
  })

  it("adds no rule: the value is not hidden by hand", () => {
    hideFound("jean@acme.com", "jean@acme.com", "EMAIL")
    expect(handHidden.size).toBe(0)
    expect(isCustomValue("jean@acme.com")).toBe(false)
  })

  it("Redact afterwards gives the same placeholder", async () => {
    const text = "mail jean@acme.com"
    hideFound(text, "jean@acme.com", "EMAIL")
    const { redacted } = replaceFindings(text, await runPipeline(text, "regex"))
    expect(redacted).toBe("mail <EMAIL_1>")
  })
})
