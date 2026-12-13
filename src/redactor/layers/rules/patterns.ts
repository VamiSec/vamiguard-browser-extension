// ROLE: the list of every regex used to SPOT sensitive values.
//
// This file is pure data - no logic. The regexes only find *candidates*;
// validators.ts and context.ts then decide if a candidate is really sensitive.
// All of them have the /g flag, so reset `lastIndex = 0` before reusing one.

// An email address, e.g. bob@example.com
export const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}/g
// A phone number: optional country code, optional area code, then 7-13 digits
// that may be separated by spaces, dots or dashes. Very greedy, so it also
// catches IPs and SSNs - context.ts filters those out.
// Lookbehind (instead of \b) so a leading "+" gets pulled into the match
// when it's preceded by whitespace, punctuation, or start of input.
export const PHONE_REGEX = /(?<![A-Za-z0-9])(?:\+?\d{1,3}[\s.-]*)?(?:\(?\d{1,4}\)?[\s.-]*)?(?:\d[\s.-]*){6,12}\d\b/g
// 13-19 digits (spaces/dashes allowed) = a possible credit card number.
// isValidLuhn() later confirms it is a real card number.
export const CC_REGEX = /\b(?:\d[\s-]*?){13,19}\b/g
// "password = xyz", "passwd: xyz", "DB_PWD is xyz".
// Groups: 1 = the label, 2 = the separator, 3 = the secret VALUE (the part we hide).
export const PASSWORD_VALUE_REGEX = /([A-Z_]*?(?:password|passcode|passwd|pwd))(\s*(?:is|=|:)\s*)([^\s,;]+)/gi
// "api_key = abc...", "secret: abc...", "access_token is abc...".
// Groups: 1 = the label, 2 = the separator, 3 = the secret VALUE (8+ chars).
// The (?!...) parts skip obvious non-secrets such as "Bearer" or plain words.
export const TOKEN_VALUE_REGEX = /(?<![A-Za-z])(api[_-]?key|access[_-]?token|id[_-]?token|refresh[_-]?token|token|secret|sessionid|session[_-]?token|auth[_-]?token|aws(?:[_\-\s]?secret[_\-\s]?access[_\-\s]?key)|aws(?:[_\-\s]?access[_\-\s]?key))(\s*(?:is|=|:)\s*["']?)(?!Bearer\b)(?!-{3})(?![a-z_]+["']?[\s\n,;)]|[a-z_]+$)([A-Za-z0-9._~+\/=:-]{8,})/gi
// US Social Security Number: 123-45-6789 (rejects invalid ranges like 000, 666, 9xx).
export const SSN_REGEX = /\b(?!666|000|9\d{2})\d{3}-(?!00)\d{2}-(?!0{4})\d{4}\b/g
// IPv4 address: four numbers 0-255 separated by dots, e.g. 192.168.1.10
export const IPV4_REGEX = /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g
// Passport number: 1-2 letters followed by 6-9 digits, e.g. AB1234567
export const PASSPORT_REGEX = /\b([A-Z]{1,2}\d{6,9})\b/g

// Generic credential-shaped run: 28+ chars from the alphabet typical of API
// keys, secrets, base64/url-safe tokens. Validated by isHighEntropySecret
// to avoid false positives on file paths, version strings, etc.
export const HIGH_ENTROPY_REGEX = /\b[A-Za-z0-9~._+\/=:-]{28,}\b/g

// HTTP header style: "Bearer eyJhbGci..." - group 1 is the token itself.
export const BEARER_TOKEN_REGEX = /\bBearer\s+([A-Za-z0-9._~+\/=:-]{20,})\b/g
// Well-known token FORMATS. These match the token on its own, even with no
// "api_key =" label in front of it.
export const TOKEN_REGEXES: RegExp[] = [
  // JWT (three base64 parts joined by dots, starts with "eyJ")
  /\beyJ[A-Za-z0-9_-]+?\.[A-Za-z0-9_-]+?\.[A-Za-z0-9_-]+?\b/g,
  // AWS access key ids (AKIA..., ASIA..., ...)
  /\b(A3T[A-Z0-9]{16}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AGPA[0-9A-Z]{16}|AIDA[0-9A-Z]{16}|AROA[0-9A-Z]{16}|AIPA[0-9A-Z]{16}|ANPA[0-9A-Z]{16}|ANVA[0-9A-Z]{16}|ASCA[0-9A-Z]{16})\b/g,
  // Google API key (AIza...)
  /\bAIza[0-9A-Za-z-_]{35}\b/g,
  // Long hex string (32-64 chars): hashes, secrets, session ids
  /\b[0-9a-f]{32,64}\b/g,
  // OpenAI key (sk-...)
  /\bsk-[A-Za-z0-9]{20,}\b/g,
  // Anthropic key (sk-ant-...)
  /\bsk-ant-[A-Za-z0-9-_]{10,}\b/g,
  // GitHub tokens (ghp_, gho_, ghu_, ghs_)
  /\b(ghp|gho|ghu|ghs)_[A-Za-z0-9]{36}\b/g,
  // GitHub fine-grained personal access token
  /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
  // GitLab personal access token
  /\bglpat-[A-Za-z0-9_-]{20,}\b/g,
  // Slack tokens (xoxb-, xoxa-, ...)
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  // SendGrid API key
  /\bSG\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  // Stripe keys (sk_live_, sk_test_, rk_live_, ...)
  /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}\b/g,
  // Twilio API key (SK + 32 hex)
  /\bSK[0-9a-fA-F]{32}\b/g,
  // npm access token
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  // Dropbox short-lived token (sl....)
  /\bsl\.[A-Za-z0-9_-]{16,}\b/g,
  // Telegram bot token (digits:secret)
  /\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g,
  // DigitalOcean tokens (doo_v1_, dop_v1_, ...)
  /\b(do[orpi]_v1_[A-Za-z0-9]{64})\b/g,
   // Private key block — multiline
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  
  // Fallback: just the BEGIN line alone is enough to warrant redaction
  /-----BEGIN [A-Z ]*(?:PRIVATE KEY|CERTIFICATE|RSA|EC|DSA)[^\n]*-----/g
]
