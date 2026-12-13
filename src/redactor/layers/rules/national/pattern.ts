// ROLE: small helpers that keep the pack regexes short and consistent.
//
// Every national pattern gets the same edges, so a number is never taken from
// the middle of a longer number or word:
//   "ID86095742719"      -> no match (glued to letters)
//   "86095742719 2024"   -> no match (another number follows, too ambiguous)
//   "+33 6 12 34 56 78"  -> no match (a leading "+" means a phone number)
//   "Steuer-ID: 86095742719." -> match

// One optional separator between two characters: space, dot or dash.
export const SEP = "[ .-]?"

// `n` digits, each pair optionally separated: "732829320", "732 829 320".
export const digits = (n: number) => `\\d(?:${SEP}\\d){${n - 1}}`

// Not glued to a letter/digit/"+", and not continuing a number like "12 345".
const START = "(?<![A-Za-z0-9+])(?<!\\d[ .-])"
const END = "(?![A-Za-z0-9])(?![ .-]\\d)"

// Wraps `body` with the edges above. Case-insensitive, so "fr76..." and
// "de136695976" are found too; checks.ts upper-cases before checking.
export const pattern = (body: string) =>
  new RegExp(`${START}(?:${body})${END}`, "gi")
