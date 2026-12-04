import { expect, test } from "bun:test"
import { convertCircuitJsonToPcbSvg } from "circuit-to-svg"
import { convertEasyEdaJsonToCircuitJson } from "lib/convert-easyeda-json-to-tscircuit-soup-json"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import raw from "./assets/C490691.raweasy.json"

const footprint = EasyEdaJsonSchema.parse(raw)
const converted = convertEasyEdaJsonToCircuitJson(footprint, {
  useModelCdn: true,
})

const TENTH_MIL_TO_MM = 0.254

const pin1Marker = footprint.packageDetail.dataStr.shape.find(
  (shape) => shape.type === "SOLIDREGION" && shape.layermask === 3,
)

const markerSizeMm = (() => {
  if (pin1Marker?.type !== "SOLIDREGION")
    throw new Error("Missing pin-1 marker")
  const xs = pin1Marker.points.map((p) => p.x)
  const ys = pin1Marker.points.map((p) => p.y)
  return {
    width: (Math.max(...xs) - Math.min(...xs)) * TENTH_MIL_TO_MM,
    height: (Math.max(...ys) - Math.min(...ys)) * TENTH_MIL_TO_MM,
  }
})()

test("C490691 draws its pin-1 marker as a 1.06 mm filled top silkscreen region", () => {
  if (pin1Marker?.type !== "SOLIDREGION")
    throw new Error("Missing pin-1 marker")
  expect(pin1Marker.fillStyle).toBe("solid")
  expect(pin1Marker.layermask).toBe(3)
  // The supplier draws the marker with two arcs, so the outline only survives
  // when the region path is expanded past its move point.
  expect(pin1Marker.points.length).toBeGreaterThan(4)
  // The arc outline is sampled into vertices, so the outline lands just inside
  // the supplier's 1.06 mm circle.
  expect(markerSizeMm.width).toBeGreaterThan(1)
  expect(markerSizeMm.width).toBeLessThan(1.1)
  expect(markerSizeMm.height).toBeGreaterThan(1)
  expect(markerSizeMm.height).toBeLessThan(1.1)
})

test("C490691 import keeps the filled pin-1 silkscreen region", () => {
  const graphics = converted.filter(
    (element) => element.type === "pcb_silkscreen_graphic",
  )
  expect(graphics).toHaveLength(1)
  const graphic = graphics[0]
  if (graphic.type !== "pcb_silkscreen_graphic") throw new Error("unreachable")
  expect(graphic.layer).toBe("top")

  const vertices = graphic.brep_shape.outer_ring.vertices
  const xs = vertices.map((vertex) => vertex.x)
  const ys = vertices.map((vertex) => vertex.y)
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1)
  expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.1)
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1)
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.1)

  // The marker sits at the pin-1 corner, left of the body and below center.
  const centerX = (Math.max(...xs) + Math.min(...xs)) / 2
  const centerY = (Math.max(...ys) + Math.min(...ys)) / 2
  expect(centerX).toBeLessThan(0)
  expect(centerY).toBeLessThan(0)

  expect(convertCircuitJsonToPcbSvg(converted)).toMatchSvgSnapshot(
    import.meta.path,
  )
})
