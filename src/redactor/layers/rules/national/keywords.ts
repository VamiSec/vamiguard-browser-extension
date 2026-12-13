// ROLE: keyword groups shared by every country, in French, English, German
// and Arabic, so a prompt in any of these languages confirms any country's
// number ("Reisepass 09AB12345" confirms a French passport).
//
// Only detectors for a CONCEPT (passport, ID card, VAT, bank account, tax ID)
// use these. Detectors for a specific name (SIREN, ICE, routing number, ...)
// keep their own words, so a weak check isn't triggered by a generic word.
//
// Matching ignores case, accents and Arabic vowel marks (see index.ts).

export const PASSPORT = [
  "passport",
  "passeport",
  "reisepass",
  "passnummer",
  "جواز السفر",
  "رقم الجواز"
]

export const ID_CARD = [
  "id card",
  "identity card",
  "national id",
  "carte d'identite",
  "piece d'identite",
  "cni",
  "cin",
  "cnie",
  "personalausweis",
  "ausweis",
  "بطاقة التعريف",
  "البطاقة الوطنية",
  "هوية",
  "رقم الهوية",
  "إقامة",
  "iqama",
  "civil id",
  "qid",
  "cpr",
  "nin",
  "nni",
  "الرقم المدني",
  "البطاقة المدنية",
  "الرقم القومي",
  "الرقم الوطني"
]

export const TAX_ID = [
  "tax id",
  "tax number",
  "tin",
  "numero fiscal",
  "identifiant fiscal",
  "matricule fiscal",
  "nif",
  "steuernummer",
  "steuer-id",
  "الرقم الضريبي",
  "المعرف الجبائي"
]

export const VAT = [
  "vat",
  "trn",
  "tax registration number",
  "tva",
  "umsatzsteuer",
  "ust-id",
  "ضريبة القيمة المضافة"
]

export const BANK = [
  "iban",
  "rib",
  "bank account",
  "account number",
  "compte",
  "kontonummer",
  "bankverbindung",
  "رقم الحساب",
  "الحساب البنكي"
]
