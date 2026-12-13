import { describe, expect, it, vi } from "vitest"

import { latestWins } from "../src/redactor/layers/ner/offscreen"
import { scan, toFindings } from "../src/redactor/layers/ner/scan"

// Layer 2 plumbing: GLiNER spans -> Findings, the not-ready path, the queue.

describe("toFindings", () => {
  const text = "Call Jean Dupont"
  const span = (label: string, score: number) => ({ start: 5, end: 16, label, score })

  it("one Finding per value, every type best score first", () => {
    expect(toFindings(text, [span("address", 0.55), span("person", 0.9)])).toEqual([
      {
        start: 5,
        end: 16,
        value: "Jean Dupont",
        layer: 2,
        types: [
          { type: "PERSON", score: 0.9 },
          { type: "ADDRESS", score: 0.55 }
        ]
      }
    ])
  })

  it("drops labels we don't use and anything touching a placeholder", () => {
    const withPlaceholder = "Hi <PERSON_1>"
    expect(toFindings(text, [span("email", 0.9)])).toEqual([])
    expect(toFindings(withPlaceholder, [{ start: 3, end: 13, label: "person", score: 0.9 }])).toEqual([])
  })
})

describe("scan while the model is not ready", () => {
  it("returns Layer 1 alone, says why, and asks again next time", async () => {
    const sendMessage = vi.fn(async () => ({ status: "downloading" }))
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const layer1 = [{ start: 0, end: 1, value: "x", layer: 1 as const, types: [{ type: "EMAIL" as const, score: 1 }] }]
    expect(await scan("x Jean", layer1)).toEqual(layer1)
    const ner = await import("../src/redactor/layers/ner/scan")
    expect(ner.nerStatus).toBe("downloading")
    await scan("x Jean", layer1)
    expect(sendMessage).toHaveBeenCalledTimes(2) // a not-ready answer is not cached
    vi.unstubAllGlobals()
  })
})

describe("scanFromLast (draw at once, no model call)", () => {
  it("reuses the last answer's values found again as whole words", async () => {
    const sendMessage = vi.fn(async () => ({ spans: [{ start: 5, end: 8, label: "person", score: 0.9 }] }))
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    await scan("Call Ann now", []) // the model's last answer: "Ann" is a person
    const { scanFromLast } = await import("../src/redactor/layers/ner/scan")

    expect(scanFromLast("Ann, call Ann back", []).map((f) => [f.start, f.value])).toEqual([
      [0, "Ann"],
      [10, "Ann"]
    ])
    expect(scanFromLast("Annual report for Joanna", [])).toEqual([]) // inside other words
    expect(scanFromLast("Call <PERSON_1> now", [])).toEqual([]) // after Redact: gone
    expect(sendMessage).toHaveBeenCalledTimes(1) // only the first scan asked the model
    vi.unstubAllGlobals()
  })
})

describe("latestWins", () => {
  it("runs one job at a time and only the newest waiting job", async () => {
    const ran: string[] = []
    let finish: () => void = () => {}
    const run = (job: string) =>
      new Promise<string>((resolve) => {
        ran.push(job)
        finish = () => resolve(`done ${job}`)
      })
    const queue = latestWins(run, "stale")
    const replies: Record<string, string> = {}
    for (const job of ["a", "b", "c"]) queue(job, (r) => (replies[job] = r))

    expect(ran).toEqual(["a"]) // b and c wait; c replaced b
    expect(replies.b).toBe("stale")
    finish()
    await vi.waitFor(() => expect(ran).toEqual(["a", "c"]))
    finish()
    await vi.waitFor(() => expect(replies).toEqual({ a: "done a", b: "stale", c: "done c" }))
  })
})
