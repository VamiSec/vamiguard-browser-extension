// ROLE: the checksum library for national identifiers (FR, DE, US, IBAN).
//
// A national pack never ships code: each detector names one of these checks
// ("nir_key", "iban_mod97", ...) and CHECKS below maps the name to the function.
// Every check is pure: the raw matched text in (spaces, dots and dashes are
// allowed), true/false out.

import { isValidLuhn } from "../validators"

// "1 85 05-78" -> "18505 78" without separators, upper-cased.
const compact = (value: string) => value.replace(/[\s.-]/g, "").toUpperCase()

const isDigits = (value: string) => /^\d+$/.test(value)

// Remainder of a long digit string divided by 97, computed piece by piece so
// numbers longer than JavaScript's safe integer range still work.
const mod97 = (digits: string) => {
  let remainder = 0
  for (const ch of digits) remainder = (remainder * 10 + (ch.charCodeAt(0) - 48)) % 97
  return remainder
}

// ISO 7064 MOD 11,10: returns the check digit for `digits`.
// Used by the German tax ID (Steuer-ID) and the German VAT number.
const iso7064Mod11_10 = (digits: string) => {
  let product = 10
  for (const ch of digits) {
    let sum = (ch.charCodeAt(0) - 48 + product) % 10
    if (sum === 0) sum = 10
    product = (sum * 2) % 11
  }
  const check = 11 - product
  return check === 10 ? 0 : check
}

// ─── France ──────────────────────────────────────────────────────────────────

// NIR (numéro de sécurité sociale): 13 characters + 2-digit key.
// key = 97 - (first 13 digits mod 97). Corsica uses 2A / 2B as the department,
// which count as 19 / 18 in the calculation.
export const isValidNir = (value: string) => {
  const nir = compact(value)
  if (!/^[12478]\d{4}(?:\d{2}|2A|2B)\d{8}$/.test(nir)) return false
  const body = nir.slice(0, 13).replace("2A", "19").replace("2B", "18")
  const key = parseInt(nir.slice(13), 10)
  return 97 - mod97(body) === key
}

// SIREN (company, 9 digits): Luhn.
export const isValidSiren = (value: string) => {
  const siren = compact(value)
  return siren.length === 9 && isValidLuhn(siren)
}

// SIRET (establishment, 14 digits): Luhn, except La Poste (SIREN 356000000),
// whose establishments use "sum of the digits is a multiple of 5" instead.
export const isValidSiret = (value: string) => {
  const siret = compact(value)
  if (siret.length !== 14 || !isDigits(siret)) return false
  if (isValidLuhn(siret)) return true
  if (!siret.startsWith("356000000")) return false
  const digitSum = Array.from(siret).reduce((sum, ch) => sum + Number(ch), 0)
  return digitSum % 5 === 0
}

// French VAT number: FR + 2-digit key + SIREN.
// key = (12 + 3 × (SIREN mod 97)) mod 97
export const isValidFrVat = (value: string) => {
  const vat = compact(value)
  const m = /^FR(\d{2})(\d{9})$/.exec(vat)
  if (!m) return false
  return (12 + 3 * mod97(m[2])) % 97 === parseInt(m[1], 10)
}

// ─── Germany ─────────────────────────────────────────────────────────────────

// Steuer-ID (tax ID): 11 digits, never starting with 0, last digit is an
// ISO 7064 MOD 11,10 check. In the first 10 digits exactly one digit appears
// 2 or 3 times and every other digit at most once; a digit used 3 times may
// not appear 3 times in a row.
export const isValidDeTaxId = (value: string) => {
  const id = compact(value)
  if (!/^[1-9]\d{10}$/.test(id)) return false
  const body = id.slice(0, 10)

  const counts = new Map<string, number>()
  for (const ch of body) counts.set(ch, (counts.get(ch) ?? 0) + 1)
  const repeated = Array.from(counts.values()).filter((n) => n > 1)
  if (repeated.length !== 1 || repeated[0] > 3) return false
  if (repeated[0] === 3 && /(\d)\1\1/.test(body)) return false

  return iso7064Mod11_10(body) === Number(id[10])
}

// German VAT number (USt-IdNr): DE + 9 digits, the last one an ISO 7064
// MOD 11,10 check over the first 8.
export const isValidDeVat = (value: string) => {
  const vat = compact(value)
  const m = /^DE(\d{8})(\d)$/.exec(vat)
  if (!m) return false
  return iso7064Mod11_10(m[1]) === Number(m[2])
}

// Rentenversicherungsnummer (pension insurance number), 12 characters:
// area (2 digits) + birth date DDMMYY + first letter of the birth name +
// serial (2 digits) + check digit. The letter counts as its position in the
// alphabet (A = 01, J = 10). Each of the 12 digits is multiplied by
// 2,1,2,5,7,1,2,1,2,1,2,1, the digits of each product are added up, and the
// total mod 10 is the check digit.
export const isValidDePensionNo = (value: string) => {
  const no = compact(value)
  if (!/^\d{8}[A-Z]\d{3}$/.test(no)) return false
  const letter = String(no.charCodeAt(8) - 64).padStart(2, "0")
  const digits = no.slice(0, 8) + letter + no.slice(9, 11)
  const weights = [2, 1, 2, 5, 7, 1, 2, 1, 2, 1, 2, 1]
  let total = 0
  for (let i = 0; i < weights.length; i += 1) {
    const product = Number(digits[i]) * weights[i]
    total += Math.floor(product / 10) + (product % 10)
  }
  return total % 10 === Number(no[11])
}

// Personalausweis / Reisepass document number. Letters avoid vowels and
// look-alikes, so only C F G H J K L M N P R T V W X Y Z and digits are used.
// 9 characters as printed on the front, or 10 when the check digit from the
// machine-readable zone is included. The check is the ICAO 9303 7-3-1 rule:
// digits keep their value, A = 10 ... Z = 35, weights 7,3,1 repeating,
// total mod 10.
export const isValidDeIdDoc = (value: string) => {
  const doc = compact(value)
  if (!/^[CFGHJKLMNPRTVWXYZ][CFGHJKLMNPRTVWXYZ0-9]{8}\d?$/.test(doc)) return false
  if (doc.length === 9) return true // no check digit to verify
  const charValue = (ch: string) =>
    /\d/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 55
  const weights = [7, 3, 1]
  let total = 0
  for (let i = 0; i < 9; i += 1) total += charValue(doc[i]) * weights[i % 3]
  return total % 10 === Number(doc[9])
}

// ─── United States ───────────────────────────────────────────────────────────

// ITIN: 9 digits starting with 9; digits 4-5 are 50-65, 70-88, 90-92 or 94-99.
// No check digit, so this is a structure check only.
export const isValidItin = (value: string) => {
  const itin = compact(value)
  if (!/^9\d{8}$/.test(itin)) return false
  const group = parseInt(itin.slice(3, 5), 10)
  return (
    (group >= 50 && group <= 65) ||
    (group >= 70 && group <= 88) ||
    (group >= 90 && group <= 92) ||
    (group >= 94 && group <= 99)
  )
}

// EIN (employer ID): 9 digits whose first two are a prefix the IRS assigns.
// No check digit.
const EIN_PREFIXES = new Set([
  "01", "02", "03", "04", "05", "06",
  "10", "11", "12", "13", "14", "15", "16",
  "20", "21", "22", "23", "24", "25", "26", "27",
  "30", "31", "32", "33", "34", "35", "36", "37", "38", "39",
  "40", "41", "42", "43", "44", "45", "46", "47", "48",
  "50", "51", "52", "53", "54", "55", "56", "57", "58", "59",
  "60", "61", "62", "63", "64", "65", "66", "67", "68",
  "71", "72", "73", "74", "75", "76", "77",
  "80", "81", "82", "83", "84", "85", "86", "87", "88",
  "90", "91", "92", "93", "94", "95", "98", "99"
])

export const isValidEin = (value: string) => {
  const ein = compact(value)
  return /^\d{9}$/.test(ein) && EIN_PREFIXES.has(ein.slice(0, 2))
}

// ABA bank routing number: 9 digits, first two in 00-12, 21-32, 61-72 or 80,
// and digits × 3,7,1,3,7,1,3,7,1 must add up to a multiple of 10.
export const isValidAbaRouting = (value: string) => {
  const aba = compact(value)
  if (!/^\d{9}$/.test(aba)) return false
  const prefix = parseInt(aba.slice(0, 2), 10)
  const prefixOk =
    prefix <= 12 ||
    (prefix >= 21 && prefix <= 32) ||
    (prefix >= 61 && prefix <= 72) ||
    prefix === 80
  if (!prefixOk) return false
  const weights = [3, 7, 1]
  let total = 0
  for (let i = 0; i < 9; i += 1) total += Number(aba[i]) * weights[i % 3]
  return total % 10 === 0
}

// Medicare Beneficiary Identifier (MBI): 11 characters with a fixed layout,
// e.g. 1EG4-TE5-MK73. Letters never include S L O I B Z. No check digit, but
// the layout is strict enough on its own.
const MBI_LETTER = "[AC-HJKMNP-RT-Y]"
const MBI_ALNUM = "[AC-HJKMNP-RT-Y0-9]"
const MBI_LAYOUT = new RegExp(
  `^[1-9]${MBI_LETTER}${MBI_ALNUM}\\d${MBI_LETTER}${MBI_ALNUM}\\d${MBI_LETTER}${MBI_LETTER}\\d\\d$`
)

export const isValidMbi = (value: string) => MBI_LAYOUT.test(compact(value))

// ─── Tunisia ─────────────────────────────────────────────────────────────────

// RIB: 20 digits (bank 2, branch 3, account 13, key 2). The key makes the
// whole number divisible by 97 - which is why every Tunisian IBAN is TN59.
export const isValidTnRib = (value: string) => {
  const rib = compact(value)
  return /^\d{20}$/.test(rib) && mod97(rib) === 0
}

// Matricule fiscal: 7 digits + control letter, then optionally
// VAT code / category / 3-digit establishment, e.g. 1234567A/P/M/000.
// The control letter's algorithm is not public (it is never I, O or U), so
// this is a structure check only.
export const isValidTnTaxId = (value: string) => {
  const id = value.replace(/[\s./-]/g, "").toUpperCase()
  return /^\d{7}[A-HJ-NP-TV-Z](?:[ABDNP][MPCNE]\d{3})?$/.test(id)
}

// ─── Morocco ─────────────────────────────────────────────────────────────────

// RIB: 24 digits (bank 3, city 3, account 16, key 2).
// key = 97 - (first 22 digits × 100 mod 97), i.e. the whole number is
// divisible by 97. Verified on real published RIBs.
export const isValidMaRib = (value: string) => {
  const rib = compact(value)
  return /^\d{24}$/.test(rib) && mod97(rib) === 0
}

// ICE (company ID): 15 digits (company 9, establishment 4, key 2), same
// mod 97 rule on the first 13 digits. Verified on real published ICEs.
export const isValidMaIce = (value: string) => {
  const ice = compact(value)
  return /^\d{15}$/.test(ice) && mod97(ice) === 0
}

// ─── Saudi Arabia ────────────────────────────────────────────────────────────

// National ID (starts with 1) or Iqama (starts with 2): 10 digits, Luhn.
export const isValidSaNationalId = (value: string) => {
  const id = compact(value)
  return /^[12]\d{9}$/.test(id) && isValidLuhn(id)
}

// VAT number: 15 digits, starting and ending with 3. No check digit.
export const isValidSaVat = (value: string) => /^3\d{13}3$/.test(compact(value))

// ─── United Arab Emirates ────────────────────────────────────────────────────

// Emirates ID: 784 (UAE country code) + birth year + 7 digits + Luhn digit,
// e.g. 784-1990-1234567-6
export const isValidEmiratesId = (value: string) => {
  const id = compact(value)
  return /^784\d{12}$/.test(id) && isValidLuhn(id)
}

// ─── Gulf and North Africa ───────────────────────────────────────────────────
// None of these has a checksum we could verify on real numbers, so the checks
// below only test the documented structure.

// True for a real calendar day (rejects 30 February).
const isRealDate = (year: number, month: number, day: number) => {
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

// Century digit (2 = 1900s, 3 = 2000s) + birth date YYMMDD at the start.
// Used by Egypt and Kuwait, which build their IDs the same way.
const startsWithBirthDate = (id: string) => {
  const year = (id[0] === "2" ? 1900 : 2000) + Number(id.slice(1, 3))
  return /^[23]/.test(id) && isRealDate(year, Number(id.slice(3, 5)), Number(id.slice(5, 7)))
}

// Egypt national ID, 14 digits: century + YYMMDD + governorate + 4-digit
// serial + check digit (its algorithm is not public, so it is not checked).
// Governorate codes as accepted by django-localflavor; 88 = born abroad.
const EG_GOVERNORATES = /^(0[1-4]|1[1-9]|2[1-9]|3[1-5]|88)$/
export const isValidEgNationalId = (value: string) => {
  const id = compact(value)
  return /^\d{14}$/.test(id) && startsWithBirthDate(id) && EG_GOVERNORATES.test(id.slice(7, 9))
}

// Kuwait civil ID, 12 digits: century + YYMMDD + serial + check digit. A
// weighted mod-11 checksum circulates online but has no official source, so
// only the structure is checked.
export const isValidKwCivilId = (value: string) => {
  const id = compact(value)
  return /^\d{12}$/.test(id) && startsWithBirthDate(id)
}

// Qatar ID (QID), 11 digits starting with the century digit 2 or 3.
export const isValidQaQid = (value: string) => /^[23]\d{10}$/.test(compact(value))

// Libya national number, 12 digits: gender (1/2) + birth year + 7-digit serial.
export const isValidLyNationalNo = (value: string) =>
  /^[12](19|20)\d{9}$/.test(compact(value))

// Oman VAT number: OM + 10 digits.
export const isValidOmVat = (value: string) => /^OM\d{10}$/.test(compact(value))

// ─── All countries ───────────────────────────────────────────────────────────

// IBAN length per country (ISO 13616 registry). An unknown country is rejected.
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22,
  BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28,
  EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23,
  GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26,
  IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20,
  LV: 21, MA: 28, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18,
  NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24,
  SC: 31, SE: 24, SI: 19, SK: 24, SM: 27, ST: 25, SV: 28, TL: 23, TN: 24,
  TR: 26, UA: 29, VA: 22, VG: 24, XK: 20
}

// IBAN: right length for its country, and after moving the first 4
// characters to the end and turning letters into numbers (A = 10 ... Z = 35),
// the whole number mod 97 must be 1.
export const isValidIban = (value: string) => {
  const iban = compact(value)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return false
  if (IBAN_LENGTHS[iban.slice(0, 2)] !== iban.length) return false
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  const digits = rearranged.replace(/[A-Z]/g, (ch) =>
    String(ch.charCodeAt(0) - 55)
  )
  return mod97(digits) === 1
}

// ─── Lookup by name (what the packs refer to) ────────────────────────────────

export const CHECKS = {
  nir_key: isValidNir,
  siren_luhn: isValidSiren,
  siret_luhn: isValidSiret,
  fr_vat_key: isValidFrVat,
  de_tax_id: isValidDeTaxId,
  de_vat: isValidDeVat,
  de_pension_no: isValidDePensionNo,
  de_id_doc: isValidDeIdDoc,
  us_itin: isValidItin,
  us_ein: isValidEin,
  aba_routing: isValidAbaRouting,
  us_mbi: isValidMbi,
  tn_rib: isValidTnRib,
  tn_tax_id: isValidTnTaxId,
  ma_rib: isValidMaRib,
  ma_ice: isValidMaIce,
  sa_national_id: isValidSaNationalId,
  sa_vat: isValidSaVat,
  ae_emirates_id: isValidEmiratesId,
  eg_national_id: isValidEgNationalId,
  kw_civil_id: isValidKwCivilId,
  qa_qid: isValidQaQid,
  ly_national_no: isValidLyNationalNo,
  om_vat: isValidOmVat,
  iban_mod97: isValidIban
} satisfies Record<string, (value: string) => boolean>

export type CheckName = keyof typeof CHECKS
