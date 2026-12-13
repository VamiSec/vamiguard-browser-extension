// ROLE: second-opinion checks that weed out FALSE POSITIVES.
//
// A regex in patterns.ts only says "this looks like a card / SSN / key".
// The functions here confirm it (or reject obvious fakes like 123-45-6789).
// They are pure: text in, true/false out, no page or state access.

// Credit cards: the Luhn checksum. Real card numbers always pass it, random
// 16-digit numbers pass only 1 time in 10.
export const isValidLuhn = (digits: string) => {
  let sum = 0
  let shouldDouble = false
  // Go right-to-left, doubling every second digit.
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let value = digits.charCodeAt(i) - 48 // "7" -> 7
    if (value < 0 || value > 9) return false // not a digit
    if (shouldDouble) {
      value *= 2
      if (value > 9) value -= 9 // same as adding the two digits of the result
    }
    sum += value
    shouldDouble = !shouldDouble
  }
  // Valid when the total is a multiple of 10.
  return sum % 10 === 0
}

// SSN: must be 9 digits and not one of the well-known fake numbers.
export const isValidSSN = (ssn: string): boolean => {
  const digits = ssn.replace(/[-\s]/g, "")
  if (digits.length !== 9) return false
  if (digits === "123456789") return false
  if (digits === "111111111") return false
  return true
}

// IPv4: skip loopback / "any" addresses - they are not sensitive.
export const isValidIPv4 =(ip: string): boolean => {
  const parts = ip.split(".")
  if (parts.length !== 4) return false
  if (ip === "127.0.0.1" || ip === "0.0.0.0") return false
  return true
}

// Passport: sensible length, and not one of the example numbers from docs.
export const isValidPassport =(passport: string): boolean => {
  if (passport.length < 7 || passport.length > 11) return false
  const testPatterns = ["A123456", "AB123456", "AA000000"]
  if (testPatterns.includes(passport)) return false
  return true
}

// Shannon entropy = how "random" a string looks, in bits per character.
// "aaaaaaaa" is ~0, English prose is ~4, a random API key is ~5+.
export const shannonEntropy = (s: string): number => {
  if (!s) return 0
  // Count how often each character appears
  const freq: Record<string, number> = {}
  for (const ch of s) freq[ch] = (freq[ch] ?? 0) + 1
  // Sum -p*log2(p) over every distinct character
  let h = 0
  const len = s.length
  for (const c of Object.values(freq)) {
    const p = c / len
    h -= p * Math.log2(p)
  }
  return h
}

// Is this long string probably a secret (and not a file path or a sentence)?
export const isHighEntropySecret = (s: string): boolean => {
  if (s.length < 28) return false
  // Must mix at least 3 of: uppercase, lowercase, digit, special-char.
  // Rules out natural language, file paths, version strings, lower-only IDs.
  const hasUpper   = /[A-Z]/.test(s)
  const hasLower   = /[a-z]/.test(s)
  const hasDigit   = /\d/.test(s)
  const hasSpecial = /[~._+\/=:-]/.test(s)
  const classes = [hasUpper, hasLower, hasDigit, hasSpecial].filter(Boolean).length
  if (classes < 3) return false
  // Reject low-entropy strings (e.g. 'aaaaaaa…1' or 'AB12AB12AB12…').
  if (shannonEntropy(s) < 3.5) return false
  return true
}
