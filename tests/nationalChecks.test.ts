// The checksum library behind the national packs. Valid numbers are public
// examples (documentation specimens, well-known company numbers) or were
// computed with an independent script; each "rejects" case changes one digit.

import { describe, expect, it } from "vitest"

import {
  CHECKS,
  isValidAbaRouting,
  isValidDeIdDoc,
  isValidDePensionNo,
  isValidDeTaxId,
  isValidDeVat,
  isValidEgNationalId,
  isValidEin,
  isValidEmiratesId,
  isValidFrVat,
  isValidIban,
  isValidItin,
  isValidKwCivilId,
  isValidLyNationalNo,
  isValidMaIce,
  isValidMaRib,
  isValidMbi,
  isValidNir,
  isValidOmVat,
  isValidQaQid,
  isValidSaNationalId,
  isValidSaVat,
  isValidSiren,
  isValidSiret,
  isValidTnRib,
  isValidTnTaxId
} from "../src/redactor/layers/rules/national/checks"

const accepts = (check: (v: string) => boolean, values: string[]) =>
  it.each(values)("accepts %s", (v) => expect(check(v)).toBe(true))

const rejects = (check: (v: string) => boolean, values: string[]) =>
  it.each(values)("rejects %s", (v) => expect(check(v)).toBe(false))

// ─── France ──────────────────────────────────────────────────────────────────

describe("isValidNir", () => {
  accepts(isValidNir, [
    "151024610204325",
    "1 51 02 46 102 043 25",
    "2 55 08 14 168 025 38",
    "1 85 05 2A 006 084 35", // Corsica, 2A counts as 19
    "1 85 05 2B 006 084 62" // Corsica, 2B counts as 18
  ])
  rejects(isValidNir, [
    "1 51 02 46 102 043 26", // wrong key
    "1 85 05 78 006 084 36", // the example from the roadmap doc: key is 91
    "3 51 02 46 102 043 25", // first digit must be 1, 2, 4, 7 or 8
    "1 51 02 46 102 043" // no key
  ])
})

describe("isValidSiren", () => {
  accepts(isValidSiren, ["732829320", "732 829 320"])
  rejects(isValidSiren, ["732829321", "73282932"])
})

describe("isValidSiret", () => {
  accepts(isValidSiret, [
    "73282932000074",
    "732 829 320 00074",
    "35600000049837" // La Poste: not Luhn, but digit sum is a multiple of 5
  ])
  rejects(isValidSiret, [
    "73282932000075",
    "35600000012345" // La Poste prefix, digit sum 29
  ])
})

describe("isValidFrVat", () => {
  accepts(isValidFrVat, ["FR40303265045", "FR 40 303265045", "fr40303265045"])
  rejects(isValidFrVat, ["FR41303265045", "DE40303265045", "FR4030326504"])
})

// ─── Germany ─────────────────────────────────────────────────────────────────

describe("isValidDeTaxId", () => {
  accepts(isValidDeTaxId, [
    "86095742719",
    "86 095 742 719",
    "65929970489", // 9 appears 3 times, not in a row
    "57549285017",
    "25768131411"
  ])
  rejects(isValidDeTaxId, [
    "86095742718", // wrong check digit
    "06095742719", // starts with 0
    "12345678903", // no repeated digit
    "11123456789", // 1 appears 3 times in a row
    "1109574271" // too short
  ])
})

describe("isValidDeVat", () => {
  accepts(isValidDeVat, ["DE136695976", "DE 136 695 976"])
  rejects(isValidDeVat, ["DE136695977", "FR136695976", "DE13669597"])
})

describe("isValidDePensionNo", () => {
  accepts(isValidDePensionNo, ["65170839J003", "65 170839 J 003"])
  rejects(isValidDePensionNo, ["65170839J004", "65170839K003", "6517083J003"])
})

describe("isValidDeIdDoc", () => {
  accepts(isValidDeIdDoc, [
    "T220001293", // ID card specimen with check digit
    "C01X00T478", // passport specimen with check digit
    "T22000129", // 9 characters: nothing to verify, format only
    "L01X00T47"
  ])
  rejects(isValidDeIdDoc, [
    "T220001294", // wrong check digit
    "A22000129", // A is not in the allowed alphabet
    "T2200012" // too short
  ])
})

// ─── United States ───────────────────────────────────────────────────────────

describe("isValidItin", () => {
  accepts(isValidItin, ["912-70-1234", "900-50-0000", "999-99-9999"])
  rejects(isValidItin, ["912-69-1234", "912-93-1234", "812-70-1234"])
})

describe("isValidEin", () => {
  accepts(isValidEin, ["12-3456789", "98-7654321"])
  rejects(isValidEin, ["07-3456789", "00-3456789", "12-345678"])
})

describe("isValidAbaRouting", () => {
  accepts(isValidAbaRouting, ["011000015", "021000021", "111000025"])
  rejects(isValidAbaRouting, ["011000016", "131000025", "01100001"])
})

describe("isValidMbi", () => {
  accepts(isValidMbi, ["1EG4-TE5-MK73", "1EG4TE5MK73"])
  rejects(isValidMbi, [
    "0EG4-TE5-MK73", // first character cannot be 0
    "1SG4-TE5-MK73", // S is never used
    "1EG4-TE5-MK7" // too short
  ])
})

// ─── Tunisia ─────────────────────────────────────────────────────────────────

describe("isValidTnRib", () => {
  // The RIB inside the documented Tunisian IBAN TN59 1000 6035 1835 9847 8831
  accepts(isValidTnRib, ["10006035183598478831", "10 006 0351835984788 31"])
  rejects(isValidTnRib, ["10006035183598478832", "1000603518359847883"])
})

describe("isValidTnTaxId", () => {
  accepts(isValidTnTaxId, [
    "1234567A/P/M/000",
    "1234567/A/P/M/000",
    "1234567 A P M 000",
    "1234567A" // short form
  ])
  rejects(isValidTnTaxId, [
    "1234567I/P/M/000", // control letter is never I, O or U
    "1234567A/X/M/000", // X is not a VAT code
    "1234567A/P/Z/000", // Z is not a category
    "123456A"
  ])
})

// ─── Morocco ─────────────────────────────────────────────────────────────────

describe("isValidMaRib", () => {
  // Published RIBs of two government donation funds
  accepts(isValidMaRib, [
    "001810007800020110620221",
    "001 810 00 780 002 011 062 03 18"
  ])
  rejects(isValidMaRib, ["001810007800020110620222", "00181000780002011062022"])
})

describe("isValidMaIce", () => {
  // Lydec's published ICE, and a documented example
  accepts(isValidMaIce, ["000230990000079", "000030394000079"])
  rejects(isValidMaIce, ["000230990000078", "00023099000007"])
})

// ─── Saudi Arabia ────────────────────────────────────────────────────────────

describe("isValidSaNationalId", () => {
  // Synthetic Luhn-valid numbers
  accepts(isValidSaNationalId, ["1234567897", "2345678904"])
  rejects(isValidSaNationalId, [
    "1234567898", // wrong check digit
    "3234567897", // must start with 1 (citizen) or 2 (resident)
    "123456789"
  ])
})

describe("isValidSaVat", () => {
  accepts(isValidSaVat, ["300000000000003", "312345678901233"])
  rejects(isValidSaVat, ["300000000000004", "200000000000003", "30000000000003"])
})

// ─── United Arab Emirates ────────────────────────────────────────────────────

describe("isValidEmiratesId", () => {
  // Synthetic Luhn-valid number
  accepts(isValidEmiratesId, ["784-1990-1234567-6", "784199012345676"])
  rejects(isValidEmiratesId, [
    "784-1990-1234567-7", // wrong check digit
    "785-1990-1234567-6", // must start with 784
    "784-1990-123456-6"
  ])
})

// ─── Gulf and North Africa (structure checks, synthetic numbers) ─────────────

describe("isValidEgNationalId", () => {
  accepts(isValidEgNationalId, [
    "29001010123456", // 1990-01-01, Cairo (01)
    "30512312112345", // 2005-12-31, Giza (21)
    "29001018812345" // born abroad (88)
  ])
  rejects(isValidEgNationalId, [
    "29002300123456", // 30 February
    "29001010523456", // 05 is not a governorate
    "49001010123456", // century must be 2 or 3
    "2900101012345"
  ])
})

describe("isValidKwCivilId", () => {
  accepts(isValidKwCivilId, ["290010112345", "300022912345"]) // 2000-02-29 exists
  rejects(isValidKwCivilId, [
    "290130112345", // month 13
    "290022912345", // 1990-02-29 does not exist
    "190010112345" // century must be 2 or 3
  ])
})

describe("isValidQaQid", () => {
  accepts(isValidQaQid, ["29063412345", "30063412345"])
  rejects(isValidQaQid, ["19063412345", "2906341234"])
})

describe("isValidLyNationalNo", () => {
  accepts(isValidLyNationalNo, ["119901234567", "220051234567"])
  rejects(isValidLyNationalNo, [
    "319901234567", // gender must be 1 or 2
    "118801234567", // year 1880
    "11990123456"
  ])
})

describe("isValidOmVat", () => {
  accepts(isValidOmVat, ["OM1234567890", "om 1234567890"])
  rejects(isValidOmVat, ["OM123456789", "AE1234567890"])
})

// ─── IBAN ────────────────────────────────────────────────────────────────────

describe("isValidIban", () => {
  accepts(isValidIban, [
    "FR7630006000011234567890189",
    "FR76 3000 6000 0112 3456 7890 189",
    "DE89370400440532013000",
    "DE89 3704 0044 0532 0130 00",
    "GB82WEST12345698765432",
    "gb82 west 1234 5698 7654 32",
    "MA64 001 810 00 780 002 011 062 02 21" // Moroccan, 28 characters
  ])
  rejects(isValidIban, [
    "FR7630006000011234567890188", // wrong check
    "DE8937040044053201300", // wrong length for DE
    "ZZ89370400440532013000" // unknown country
  ])
})

// ─── Lookup ──────────────────────────────────────────────────────────────────

describe("CHECKS", () => {
  it("maps each name to its function", () => {
    expect(CHECKS.nir_key).toBe(isValidNir)
    expect(CHECKS.iban_mod97).toBe(isValidIban)
    expect(Object.keys(CHECKS)).toHaveLength(25)
  })
})
