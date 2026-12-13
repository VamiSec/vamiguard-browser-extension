// Country flags for the National IDs screen (flag-icons, MIT: assets/flags/LICENSE).
// Kept apart from countries.ts so the tests can load that file without Plasmo's asset imports.

import AE from "data-base64:../../assets/flags/ae.svg"
import BH from "data-base64:../../assets/flags/bh.svg"
import DE from "data-base64:../../assets/flags/de.svg"
import DZ from "data-base64:../../assets/flags/dz.svg"
import EG from "data-base64:../../assets/flags/eg.svg"
import FR from "data-base64:../../assets/flags/fr.svg"
import KW from "data-base64:../../assets/flags/kw.svg"
import LY from "data-base64:../../assets/flags/ly.svg"
import MA from "data-base64:../../assets/flags/ma.svg"
import MR from "data-base64:../../assets/flags/mr.svg"
import OM from "data-base64:../../assets/flags/om.svg"
import QA from "data-base64:../../assets/flags/qa.svg"
import SA from "data-base64:../../assets/flags/sa.svg"
import TN from "data-base64:../../assets/flags/tn.svg"
import US from "data-base64:../../assets/flags/us.svg"

import type { Country } from "../redactor/layers/rules/national/types"

export const FLAGS: Record<Country, string> = { FR, DE, US, TN, MA, DZ, LY, MR, EG, SA, AE, KW, QA, BH, OM }
