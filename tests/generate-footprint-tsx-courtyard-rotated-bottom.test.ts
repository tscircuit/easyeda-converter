import { expect, test } from "bun:test"
import { su } from "@tscircuit/circuit-json-util"
import type { AnyCircuitElement } from "circuit-json"
import { runTscircuitCode } from "tscircuit"
import { generateFootprintTsx } from "../lib/websafe/generate-footprint-tsx"

test("generateFootprintTsx preserves rotated SMT pads, pcb_courtyard_rect, and bottom layers", async () => {
  const inputCircuitJson: AnyCircuitElement[] = [
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pad_rot_rect",
      shape: "rotated_rect",
      x: -1.5,
      y: 0,
      width: 1,
      height: 2,
      ccw_rotation: 45,
      port_hints: ["pin1"],
      layer: "bottom",
    },
    {
      type: "pcb_smtpad",
      pcb_smtpad_id: "pad_rot_pill",
      shape: "rotated_pill",
      x: 1.5,
      y: 0,
      width: 1,
      height: 2,
      radius: 0.5,
      ccw_rotation: 30,
      port_hints: ["pin2"],
      layer: "bottom",
    },
    {
      type: "pcb_silkscreen_circle",
      pcb_silkscreen_circle_id: "ss_circle_1",
      pcb_component_id: "pcb_component_1",
      center: { x: 0, y: 0 },
      radius: 1.2,
      stroke_width: 0.15,
      layer: "bottom",
    },
    {
      type: "pcb_courtyard_rect",
      pcb_courtyard_rect_id: "cy_rect_1",
      pcb_component_id: "pcb_component_1",
      center: { x: 0, y: 0 },
      width: 6,
      height: 4,
      ccw_rotation: 30,
      layer: "bottom",
    },
  ]

  const footprintTsx = generateFootprintTsx(inputCircuitJson)
  const outputCircuitJson = await runTscircuitCode(`
    export default () => (
      <board width="20mm" height="20mm">
        <chip name="U1" footprint={${footprintTsx}} />
      </board>
    )
  `)

  const pads = su(outputCircuitJson).pcb_smtpad.list()
  expect(pads).toHaveLength(2)
  expect(pads.every((pad) => pad.layer === "bottom")).toBe(true)

  const silkscreenCircles = su(outputCircuitJson).pcb_silkscreen_circle.list()
  expect(silkscreenCircles).toHaveLength(1)
  expect(silkscreenCircles[0]?.layer).toBe("bottom")

  const courtyardRects = su(outputCircuitJson).pcb_courtyard_rect.list()
  expect(courtyardRects).toHaveLength(1)
  expect(courtyardRects[0]?.layer).toBe("bottom")
  expect(courtyardRects[0]?.width).toBeCloseTo(6, 4)
  expect(courtyardRects[0]?.height).toBeCloseTo(4, 4)
  expect(courtyardRects[0]?.ccw_rotation).toBeCloseTo(30, 4)
})
