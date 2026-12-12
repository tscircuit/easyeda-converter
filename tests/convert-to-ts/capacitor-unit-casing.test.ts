import { expect, test } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertBetterEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import { normalizeCapacitanceValue } from "lib/websafe/convert-to-typescript-component/is-capacitor-component"
import { runTscircuitCode } from "tscircuit"
import capacitorRawEasy from "../assets/C1525.raweasy.json"

test(
  "normalizes non-canonical EasyEDA capacitance unit casing to SI units",
  async () => {
    const unitCases = [
      ["100PF", "100pF"],
      ["100pf", "100pF"],
      ["10NF", "10nF"],
      ["4.7UF", "4.7uF"],
      ["1µf", "1uF"],
      ["1MF", "1mF"],
      ["2.2f", "2.2F"],
    ] as const

    for (const [raw, normalized] of unitCases) {
      expect(normalizeCapacitanceValue(raw)).toBe(normalized)
    }

    const rawClone = structuredClone(capacitorRawEasy)
    rawClone.dataStr.head.c_para.Value = "100PF"
    const tsx = await convertBetterEasyToTsx({
      betterEasy: EasyEdaJsonSchema.parse(rawClone),
    })
    expect(tsx).toContain('capacitance="100pF"')

    const circuitJson = await runTscircuitCode(tsx)
    const capacitor = circuitJson.find(
      (element) =>
        element.type === "source_component" && "capacitance" in element,
    )
    expect(
      capacitor && "capacitance" in capacitor
        ? capacitor.capacitance
        : undefined,
    ).toBeCloseTo(1e-10, 15)
  },
  { timeout: 20_000 },
)
