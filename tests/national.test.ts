// findNationalMatches: realistic sentences per country. Checks themselves are
// tested in nationalChecks.test.ts; here we test patterns, keywords, edges,
// the country filter and who wins when two detectors want the same text.

import { describe, expect, it } from "vitest"

import { findNationalMatches } from "../src/redactor/layers/rules/national"
import { COUNTRIES, type Country } from "../src/redactor/layers/rules/national/types"

const ALL: Country[] = ["FR", "DE", "US"]

// [type, value] pairs, in reading order.
const found = (text: string, countries: Country[] = ALL) =>
  findNationalMatches(text, countries).map((m) => [m.type, m.value])

describe("found without a keyword (the check is enough)", () => {
  it.each([
    ["Mon numéro est le 1 51 02 46 102 043 25.", "FR_NIR", "1 51 02 46 102 043 25"],
    ["Notre numéro FR40303265045 figure sur la facture", "FR_VAT", "FR40303265045"],
    ["Bitte Nummer 86 095 742 719 eintragen", "DE_TAX_ID", "86 095 742 719"],
    ["Rechnung an DE136695976", "DE_VAT", "DE136695976"],
    ["Meine Nummer ist 65 170839 J 003", "DE_PENSION_NO", "65 170839 J 003"],
    ["my number is 1EG4-TE5-MK73", "US_MBI", "1EG4-TE5-MK73"],
    ["file it under 912-70-1234 please", "US_ITIN", "912-70-1234"],
    ["send it to DE89370400440532013000", "IBAN", "DE89370400440532013000"]
  ])("%s", (text, type, value) => {
    expect(found(text)).toEqual([[type, value]])
  })

  it("trims an IBAN that runs into the next word", () => {
    expect(found("Virez sur FR76 3000 6000 0112 3456 7890 189 merci")).toEqual([
      ["IBAN", "FR76 3000 6000 0112 3456 7890 189"]
    ])
  })

  it("rejects a wrong checksum", () => {
    expect(found("NIR 1 51 02 46 102 043 26")).toEqual([])
  })
})

describe("found only with a keyword", () => {
  it.each([
    ["SIRET : 732 829 320 00074", "FR_SIRET", "732 829 320 00074"],
    ["notre SIREN est 732 829 320", "FR_SIREN", "732 829 320"],
    ["numéro de passeport 09AB12345", "FR_PASSPORT", "09AB12345"],
    ["carte d’identité n° X4RTBPFW4", "FR_ID_CARD", "X4RTBPFW4"],
    ["Ausweisnummer T22000129", "DE_ID_DOC", "T22000129"],
    ["routing number 021000021", "US_ROUTING", "021000021"],
    ["EIN: 12-3456789", "US_EIN", "12-3456789"],
    ["ITIN 912701234", "US_ITIN", "912701234"],
    ["passport number 123456789", "US_PASSPORT", "123456789"]
  ])("%s", (text, type, value) => {
    expect(found(text)).toEqual([[type, value]])
  })

  it.each([
    "ref 732 829 320 00074",
    "ref 732 829 320",
    "code 09AB12345",
    "code T22000129",
    "call 021000021",
    "ref 12-3456789"
  ])("not without it: %s", (text) => {
    expect(found(text)).toEqual([])
  })

  it("matches keywords as whole words only", () => {
    // "ein" is inside "kein": not the EIN keyword.
    expect(found("kein 12-3456789")).toEqual([])
  })

  it("ignores case and accents in keywords", () => {
    expect(found("NUMERO DE SECURITE SOCIALE 1 51 02 46 102 043 25")).toEqual([
      ["FR_NIR", "1 51 02 46 102 043 25"]
    ])
  })
})

describe("edges: never take part of a longer number or word", () => {
  it.each([
    "ID86095742719",
    "86095742719 2024",
    "860957427195",
    "call me at +33 6 12 34 56 78"
  ])("%s", (text) => {
    expect(found(text)).toEqual([])
  })
})

describe("who wins", () => {
  it("a SIRET is not also reported as the SIREN inside it", () => {
    expect(found("SIRET 73282932000074")).toEqual([["FR_SIRET", "73282932000074"]])
  })

  it("several numbers come back in reading order", () => {
    expect(found("TVA FR40303265045, SIRET 73282932000074")).toEqual([
      ["FR_VAT", "FR40303265045"],
      ["FR_SIRET", "73282932000074"]
    ])
  })

  it("the first ticked country wins a tie", () => {
    // C12345678 is both a valid US passport and a valid German ID document.
    expect(found("passport C12345678", ["US", "DE"])).toEqual([
      ["US_PASSPORT", "C12345678"]
    ])
    expect(found("passport C12345678", ["DE", "US"])).toEqual([
      ["DE_ID_DOC", "C12345678"]
    ])
  })
})

describe("country filter", () => {
  it("skips packs whose country is not ticked", () => {
    expect(found("NIR 1 51 02 46 102 043 25", ["DE"])).toEqual([])
  })

  it("always looks for IBANs, even with no country ticked", () => {
    expect(found("IBAN DE89370400440532013000", [])).toEqual([
      ["IBAN", "DE89370400440532013000"]
    ])
  })

  it("returns where each match is", () => {
    const text = "SIREN 732 829 320"
    const [m] = findNationalMatches(text, ["FR"])
    expect(text.slice(m.start, m.end)).toBe("732 829 320")
  })
})

// ─── Tunisia, Morocco, Saudi Arabia, UAE ─────────────────────────────────────

const EVERY: Country[] = [...COUNTRIES]
const foundAll = (text: string) => found(text, EVERY)

describe("Arab countries: found without a keyword", () => {
  it.each([
    ["Virement sur 10 006 0351835984788 31", "TN_RIB", "10 006 0351835984788 31"],
    ["Notre MF 1234567A/P/M/000", "TN_TAX_ID", "1234567A/P/M/000"],
    ["transfer to 001 810 00 780 002 011 062 02 21", "MA_RIB", "001 810 00 780 002 011 062 02 21"],
    ["Lydec 000230990000079", "MA_ICE", "000230990000079"],
    ["Hier ist 784-1990-1234567-6", "AE_EMIRATES_ID", "784-1990-1234567-6"],
    ["الرقم 784-1990-1234567-6", "AE_EMIRATES_ID", "784-1990-1234567-6"],
    ["IBAN MA64 001 810 00 780 002 011 062 02 21", "IBAN", "MA64 001 810 00 780 002 011 062 02 21"]
  ])("%s", (text, type, value) => {
    expect(foundAll(text)).toEqual([[type, value]])
  })
})

describe("Arab countries: keyword in any of the 4 languages", () => {
  it.each([
    ["Mon CIN est 05123456", "TN_CIN", "05123456"],
    ["My ID card number is 05123456", "TN_CIN", "05123456"],
    ["Mein Personalausweis 05123456", "TN_CIN", "05123456"],
    ["رقم بطاقة التعريف 05123456", "TN_CIN", "05123456"],
    ["matricule fiscal 1234567A", "TN_TAX_ID", "1234567A"],
    ["CNIE BE123456", "MA_CIN", "BE123456"],
    ["البطاقة الوطنية BE123456", "MA_CIN", "BE123456"],
    ["رقم الهوية 1234567897", "SA_NATIONAL_ID", "1234567897"],
    ["Iqama number 2345678904", "SA_NATIONAL_ID", "2345678904"],
    ["الرقم الضريبي 300000000000003", "SA_VAT", "300000000000003"],
    ["TRN 100123456700003", "AE_TRN", "100123456700003"]
  ])("%s", (text, type, value) => {
    expect(foundAll(text)).toEqual([[type, value]])
  })

  it.each(["ref 05123456", "code BE123456", "call 2345678904", "ref 100123456700003"])(
    "not without it: %s",
    (text) => expect(foundAll(text)).toEqual([])
  )
})

describe("shared keyword groups", () => {
  it.each([
    ["Reisepass 09AB12345", "FR_PASSPORT"], // German word, French passport
    ["رقم الجواز 09AB12345", "FR_PASSPORT"], // Arabic word, French passport
    ["passeport 123456789", "US_PASSPORT"] // French word, US passport
  ])("%s", (text, type) => {
    expect(foundAll(text).map(([t]) => t)).toEqual([type])
  })
})

describe("Arabic text", () => {
  it("finds numbers typed with Arabic digits, and reports them as typed", () => {
    expect(foundAll("رقم بطاقة التعريف ٠٥١٢٣٤٥٦")).toEqual([["TN_CIN", "٠٥١٢٣٤٥٦"]])
  })

  it("ignores hamza and ta marbuta differences in keywords", () => {
    // Keyword list has "إقامة"; the text writes "الاقامه".
    expect(foundAll("رقم الاقامه 2345678904")).toEqual([["SA_NATIONAL_ID", "2345678904"]])
  })
})

describe("Arab countries: who wins", () => {
  it("a 15-digit VAT number goes to the first ticked country", () => {
    expect(found("VAT 300000000000003", ["SA", "AE"])).toEqual([
      ["SA_VAT", "300000000000003"]
    ])
    expect(found("VAT 300000000000003", ["AE", "SA"])).toEqual([
      ["AE_TRN", "300000000000003"]
    ])
  })

  it("an IBAN is not also reported as the RIB inside it", () => {
    expect(foundAll("IBAN TN59 1000 6035 1835 9847 8831")).toEqual([
      ["IBAN", "TN59 1000 6035 1835 9847 8831"]
    ])
  })
})

// ─── Gulf and North Africa ───────────────────────────────────────────────────

describe("Gulf and North Africa: found without a keyword", () => {
  it.each([
    ["Here is 29001010123456", "EG_NATIONAL_ID", "29001010123456"],
    ["الرقم القومي 29001010123456", "EG_NATIONAL_ID", "29001010123456"],
    ["Rechnung OM1234567890", "OM_VAT", "OM1234567890"]
  ])("%s", (text, type, value) => {
    expect(foundAll(text)).toEqual([[type, value]])
  })
})

describe("Gulf and North Africa: found with a keyword", () => {
  it.each([
    ["الرقم المدني 290010112345", "KW", "KW_CIVIL_ID", "290010112345"],
    ["QID 29063412345", "QA", "QA_QID", "29063412345"],
    ["CPR 900112345", "BH", "BH_CPR", "900112345"],
    ["VAT 200012345600003", "BH", "BH_VAT", "200012345600003"],
    ["civil id 12345678", "OM", "OM_CIVIL_ID", "12345678"],
    ["tax id 123-456-789", "EG", "EG_TAX_ID", "123-456-789"],
    ["NIN 123456789012345678", "DZ", "DZ_NIN", "123456789012345678"],
    ["NIF 000016001234567", "DZ", "DZ_NIF", "000016001234567"],
    ["الرقم الوطني 119901234567", "LY", "LY_NATIONAL_NO", "119901234567"],
    ["NNI 1234567890", "MR", "MR_NNI", "1234567890"]
  ] as const)("%s (%s)", (text, country, type, value) => {
    expect(found(text, [country])).toEqual([[type, value]])
  })

  it.each([
    ["ref 290010112345", "KW"],
    ["ref 900112345", "BH"],
    ["ref 123456789012345678", "DZ"],
    ["ref 1234567890", "MR"]
  ] as const)("not without it: %s (%s)", (text, country) => {
    expect(found(text, [country])).toEqual([])
  })

  it("CURRENT BEHAVIOUR: with every country ticked, a tie goes to the first one", () => {
    // A 12-digit number after "civil id" fits Kuwait but also an old French
    // CNI (no check); France comes first in the default list. The country
    // selector (user ticks only Kuwait) avoids this.
    expect(foundAll("civil id 290010112345")).toEqual([["FR_ID_CARD", "290010112345"]])
  })
})
