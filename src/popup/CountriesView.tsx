import React from "react"

import type { Country } from "../redactor/layers/rules/national/types"
import { GROUPS, identifierList } from "./countries"
import { FLAGS } from "./flags"
import { IconCheck } from "./icons"
import { Checkbox, SubHeader, ViewTitle } from "./ui"

// One card per country: flag, name, the numbers it covers as chips. The whole card toggles it.
export const CountriesView: React.FC<{
  selected: Country[]
  onChange: (next: Country[]) => void
  onBack: () => void
}> = ({ selected, onChange, onBack }) => (
  <>
    <SubHeader onBack={onBack} backLabel="Back" />
    <div className="view-body">
      <ViewTitle>National IDs</ViewTitle>
      <p className="lede">Tick the countries whose ID, tax and bank numbers you handle.</p>
      <div className="iban-note">
        <IconCheck className="ico" />
        <span>
          <strong>IBANs</strong> are always checked, whatever you tick.
        </span>
      </div>
      {GROUPS.map(({ label, countries }) => {
        const ticked = countries.filter(([code]) => selected.includes(code)).length
        return (
          <section key={label}>
            <h3 className="section-label country-group">
              {label}
              <span className={`count${ticked ? " on" : ""}`}>
                {ticked} of {countries.length}
              </span>
            </h3>
            <ul className="country-list">
              {countries.map(([code, name]) => {
                const on = selected.includes(code)
                return (
                  <li key={code}>
                    <label className={`country${on ? " on" : ""}`}>
                      <img className="flag" src={FLAGS[code]} alt="" />
                      <span className="grow">
                        <span className="cname">{name}</span>
                        <span className="chips">
                          {identifierList(code).map((id) => (
                            <span key={id} className="id-chip">
                              {id}
                            </span>
                          ))}
                        </span>
                      </span>
                      <Checkbox
                        label={name}
                        checked={on}
                        onChange={(next) =>
                          onChange(next ? [...selected, code] : selected.filter((c) => c !== code))
                        }
                      />
                    </label>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      <p className="hint">If a number fits several ticked countries, the one ticked first wins.</p>
    </div>
  </>
)
