import { expect, test } from "bun:test"
import { pcb_plated_hole } from "circuit-json"
import { PadSchema } from "../../lib/schemas/package-detail-shape-schema"
import { getEasyEdaPlatedHoleGeometry } from "../../lib/utils/get-easyeda-plated-hole-geometry"

test("preserves polygon pad outline and drill geometry for plated POLYGON pads", () => {
  const pad = PadSchema.parse({
    type: "PAD",
    shape: "POLYGON",
    center: { x: 4000, y: 3000 },
    width: 0,
    height: 0,
    layermask: 11,
    number: 1,
    holeRadius: 1.9685,
    points: [
      [3995, 2996],
      [4005, 2996],
      [4005, 3004],
      [3995, 3004],
    ],
    rotation: 0,
    plated: true,
  })

  const geometry = getEasyEdaPlatedHoleGeometry(pad)
  const parsedHole = pcb_plated_hole.parse({
    type: "pcb_plated_hole",
    pcb_plated_hole_id: "pcb_plated_hole_1",
    x: 0,
    y: 0,
    layers: ["top", "bottom"],
    ...geometry,
  })

  expect(parsedHole.shape).toBe("hole_with_polygon_pad")
  if (parsedHole.shape !== "hole_with_polygon_pad") {
    throw new Error("Expected hole_with_polygon_pad")
  }
  expect(parsedHole.hole_shape).toBe("circle")
  expect(parsedHole.hole_diameter).toBeCloseTo(1, 4)
  expect(parsedHole.pad_outline).toHaveLength(4)
  expect(parsedHole.pad_outline[0]?.x).toBeCloseTo(-1.27, 4)
  expect(parsedHole.pad_outline[0]?.y).toBeCloseTo(1.016, 4)
})
