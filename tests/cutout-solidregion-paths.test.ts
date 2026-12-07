import { expect, test } from "bun:test"
import { convertEasyEdaJsonToCircuitJson } from "lib/convert-easyeda-json-to-tscircuit-soup-json"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { generateFootprintTsx } from "lib/websafe/generate-footprint-tsx"
import rawJson from "tests/assets/C41413180.raweasy.json"
import { runTscircuitCode } from "tscircuit"

const withCutoutRegion = (pathData: string, layer = 11) => {
  const payload = structuredClone(rawJson)
  payload.packageDetail.dataStr.shape.push(
    `SOLIDREGION~${layer}~~${pathData}~cutout~test-cutout~~~~0`,
  )
  return EasyEdaJsonSchema.parse(payload)
}

test("expands arc-based SOLIDREGION board cutouts through conversion and TSX", async () => {
  const pathData =
    "M 4000 3000 L 4010 3000 A 5 5 0 0 1 4010 3010 L 4000 3010 A 5 5 0 0 1 4000 3000 Z"
  const circuitJson = convertEasyEdaJsonToCircuitJson(
    withCutoutRegion(pathData),
  )
  const cutout = circuitJson.find((element) => element.type === "pcb_cutout")
  if (!cutout || cutout.shape !== "polygon") {
    throw new Error("Expected a polygon pcb_cutout")
  }

  expect(cutout.points.length).toBeGreaterThan(6)
  expect(cutout.points[0]).toEqual(cutout.points.at(-1)!)

  const xs = cutout.points.map((point) => point.x)
  const ys = cutout.points.map((point) => point.y)
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(20 * 0.254, 6)
  expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(10 * 0.254, 6)

  const footprint = generateFootprintTsx([cutout])
  const rendered = await runTscircuitCode(`
    export default () => (
      <board width="14mm" height="10mm">
        <chip name="J1" footprint={${footprint}} />
      </board>
    )
  `)
  const nativeCutout = rendered.find((element) => element.type === "pcb_cutout")
  if (!nativeCutout || nativeCutout.shape !== "polygon") {
    throw new Error("Expected the native polygon cutout")
  }
  expect(nativeCutout.points).toHaveLength(cutout.points.length)
  for (const [index, point] of nativeCutout.points.entries()) {
    expect(point.x).toBeCloseTo(cutout.points[index]!.x, 7)
    expect(point.y).toBeCloseTo(cutout.points[index]!.y, 7)
  }
})

test.each([
  "M 4000 3000 H 4010 V 3010 L 4000 3010 Z",
  "m 4000 3000 h 10 v 10 l -10 0 z",
  "M 4000 3000 L 4010 3000 4010 3010 4000 3010 Z",
])(
  "expands H/V, relative, and repeated-coordinate SOLIDREGION cutouts: %s",
  (pathData) => {
    const circuitJson = convertEasyEdaJsonToCircuitJson(
      withCutoutRegion(pathData),
    )
    const cutout = circuitJson.find((element) => element.type === "pcb_cutout")
    if (!cutout || cutout.shape !== "polygon") {
      throw new Error("Expected a polygon pcb_cutout")
    }

    expect(cutout.points).toHaveLength(5)
    const expectedOffsets = [
      { x: 0, y: 0 },
      { x: 2.54, y: 0 },
      { x: 2.54, y: -2.54 },
      { x: 0, y: -2.54 },
      { x: 0, y: 0 },
    ]
    const origin = cutout.points[0]!
    for (const [index, point] of cutout.points.entries()) {
      expect(point.x - origin.x).toBeCloseTo(expectedOffsets[index]!.x, 7)
      expect(point.y - origin.y).toBeCloseTo(expectedOffsets[index]!.y, 7)
    }
  },
)

test("expands Bezier SOLIDREGION board cutouts", () => {
  const cubicPath = "M 3992 2998 C 3992 2999 3994 2999 3994 2998 L 3992 2998 Z"
  const circuitJson = convertEasyEdaJsonToCircuitJson(
    withCutoutRegion(cubicPath),
  )
  const cutout = circuitJson.find((element) => element.type === "pcb_cutout")
  if (!cutout || cutout.shape !== "polygon") {
    throw new Error("Expected a polygon pcb_cutout")
  }

  expect(cutout.points.length).toBeGreaterThan(4)
  expect(cutout.points[0]).toEqual(cutout.points.at(-1)!)
  expect(
    Math.max(...cutout.points.map((point) => point.y)) -
      Math.min(...cutout.points.map((point) => point.y)),
  ).toBeCloseTo(0.75 * 0.254, 7)
})

test.each([
  ["M 3992 3000 L 3994", "Invalid EasyEDA SOLIDREGION path"],
  [
    "M 3992 3000 L 3994 3000 Z M 3993 3001 L 3994 3001 Z",
    "Multiple EasyEDA SOLIDREGION subpaths are not supported",
  ],
  [
    "M 3992 3000 Q 10000003992 10000003000 20000003992 3000 L 3992 3000 Z",
    "Bezier curve exceeds the subdivision limit",
  ],
])(
  "rejects malformed or unsupported physical SOLIDREGION cutout paths: %s",
  (pathData, reason) => {
    expect(() =>
      convertEasyEdaJsonToCircuitJson(withCutoutRegion(pathData)),
    ).toThrow(reason)
  },
)
