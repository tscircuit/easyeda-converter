import { expect, test } from "bun:test"
import {
  convertCircuitJsonToPcbSvg,
  convertCircuitJsonToSchematicSvg,
} from "circuit-to-svg"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertRawEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import { isSwitchCategoryComponent } from "lib/websafe/convert-to-typescript-component/is-switch-category-component"
import { runTscircuitCode } from "tscircuit"
import rotarySwitchRawEasy from "../assets/C7428714.raweasy.json"

const renderRotarySwitch = async () => {
  const tsx = await convertRawEasyToTsx({ rawEasy: rotarySwitchRawEasy })
  const circuitJson = await runTscircuitCode(`${tsx}
export default () => (
  <board width="16mm" height="16mm">
    <RS_03 name="SW1" />
  </board>
)
`)
  return { tsx, circuitJson }
}

test("classifies C7428714 as a mechanical switch from its SW-TH package and renders all 8 terminals", async () => {
  const betterEasy = EasyEdaJsonSchema.parse(rotarySwitchRawEasy)
  expect(isSwitchCategoryComponent(betterEasy)).toBe(true)

  const { tsx, circuitJson } = await renderRotarySwitch()
  expect(tsx).toContain("<chip")
  expect(tsx).not.toContain("symbol={")
  expect(tsx).not.toContain("<switch")

  const sourcePorts = circuitJson.filter(
    (element) => element.type === "source_port",
  )
  const schematicPorts = circuitJson.filter(
    (element) => element.type === "schematic_port",
  )
  const pcbPorts = circuitJson.filter((element) => element.type === "pcb_port")
  const platedHoles = circuitJson.filter(
    (element) => element.type === "pcb_plated_hole",
  )

  expect(sourcePorts).toHaveLength(8)
  expect(schematicPorts).toHaveLength(8)
  expect(pcbPorts).toHaveLength(8)
  expect(platedHoles).toHaveLength(8)

  for (const pinNumber of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const sourcePort = sourcePorts.find(
      (port) => port.pin_number === pinNumber,
    )!
    const schematicPort = schematicPorts.find(
      (port) => port.pin_number === pinNumber,
    )!
    const pcbPort = pcbPorts.find(
      (port) => port.source_port_id === sourcePort.source_port_id,
    )!
    const platedHole = platedHoles.find((hole) =>
      hole.port_hints?.includes(`pin${pinNumber}`),
    )!
    expect(schematicPort.source_port_id).toBe(sourcePort.source_port_id)
    expect(platedHole.pcb_port_id).toBe(pcbPort.pcb_port_id)
  }

  const sourceComponent = circuitJson.find(
    (element) => element.type === "source_component",
  )
  expect(sourceComponent?.are_pins_interchangeable).not.toBe(true)
}, 20_000)

test("renders C7428714 schematic and PCB snapshots", async () => {
  const { circuitJson } = await renderRotarySwitch()
  await expect(
    convertCircuitJsonToSchematicSvg(circuitJson),
  ).toMatchSvgSnapshot(import.meta.path, "C7428714-schematic")
  await expect(convertCircuitJsonToPcbSvg(circuitJson)).toMatchSvgSnapshot(
    import.meta.path,
    "C7428714-pcb",
  )
}, 20_000)
