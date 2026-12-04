import { expect, test } from "bun:test"
import { generateFootprintTsx } from "lib/websafe/generate-footprint-tsx"
import { runTscircuitCode } from "tscircuit"

test("serializes filled and strokeless pcb_silkscreen_rect with core-supported props", async () => {
  const footprint = generateFootprintTsx([
    {
      type: "pcb_silkscreen_rect",
      pcb_silkscreen_rect_id: "rect_filled_no_stroke",
      pcb_component_id: "pcb_component_1",
      layer: "top",
      center: { x: 0, y: 0 },
      width: 2,
      height: 1,
      stroke_width: 0.15,
      is_filled: true,
      has_stroke: false,
    },
    {
      type: "pcb_silkscreen_rect",
      pcb_silkscreen_rect_id: "rect_filled_with_stroke",
      pcb_component_id: "pcb_component_1",
      layer: "top",
      center: { x: 4, y: 0 },
      width: 2,
      height: 1,
      stroke_width: 0.2,
      is_filled: true,
      has_stroke: true,
    },
  ])

  const circuitJson = await runTscircuitCode(`
    export default () => (
      <board width="12mm" height="8mm">
        <chip name="U1" footprint={${footprint}} />
      </board>
    )
  `)

  const rects = circuitJson
    .filter((element) => element.type === "pcb_silkscreen_rect")
    .sort((a, b) => a.center.x - b.center.x)

  expect(rects).toHaveLength(2)
  expect(rects[0]?.is_filled).toBe(true)
  expect(rects[0]?.stroke_width).toBe(0)
  expect(rects[1]?.is_filled).toBe(true)
  expect(rects[1]?.stroke_width).toBeCloseTo(0.2, 5)
})
