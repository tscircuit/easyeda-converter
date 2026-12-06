import { expect, test } from "bun:test"
import { EasyEdaJsonSchema, convertEasyEdaJsonToCircuitJson } from "lib/index"
import rawJson from "tests/assets/C14877.raweasy.json"

const documentLayer = 12

test("C14877 keeps mechanical drawing arcs off the top silkscreen", () => {
  const parsed = EasyEdaJsonSchema.parse(rawJson)
  const circuitJson = convertEasyEdaJsonToCircuitJson(parsed) as any[]
  const shapes = parsed.packageDetail.dataStr.shape as any[]

  const sourceDocumentArcs = shapes.filter(
    (shape) => shape.type === "ARC" && shape.layer === documentLayer,
  )
  expect(sourceDocumentArcs).toHaveLength(2)

  const sourceSilkscreenStrokes = shapes.filter(
    (shape) =>
      (shape.type === "TRACK" || shape.type === "ARC") &&
      (shape.layer === 3 || shape.layer === 4),
  ).length
  const silkscreenPaths = circuitJson.filter(
    (element) => element.type === "pcb_silkscreen_path",
  )
  expect(silkscreenPaths).toHaveLength(sourceSilkscreenStrokes)

  const documentArcPaths = circuitJson.filter(
    (element) =>
      element.type === "pcb_fabrication_note_path" &&
      String(element.pcb_fabrication_note_path_id).startsWith(
        "pcb_fabrication_note_arc_",
      ),
  )
  expect(documentArcPaths).toHaveLength(sourceDocumentArcs.length)

  for (const path of documentArcPaths) {
    expect(path.layer).toBe("top")
    expect(path.route.length).toBeGreaterThan(2)
  }
})

test("C14877 keeps the silkscreen arcs that belong on the silkscreen", () => {
  const parsed = EasyEdaJsonSchema.parse(rawJson)
  const circuitJson = convertEasyEdaJsonToCircuitJson(parsed) as any[]
  const shapes = parsed.packageDetail.dataStr.shape as any[]

  const silkscreenArcCount = shapes.filter(
    (shape) => shape.type === "ARC" && (shape.layer === 3 || shape.layer === 4),
  ).length
  const silkscreenArcPaths = circuitJson.filter(
    (element) =>
      element.type === "pcb_silkscreen_path" &&
      String(element.pcb_silkscreen_path_id).startsWith("pcb_silkscreen_arc_"),
  )
  expect(silkscreenArcPaths).toHaveLength(silkscreenArcCount)
})
