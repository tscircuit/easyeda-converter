import { expect, test } from "bun:test"
import { su } from "@tscircuit/circuit-json-util"
import { convertEasyEdaJsonToCircuitJson } from "../../lib/convert-easyeda-json-to-tscircuit-soup-json"
import { EasyEdaJsonSchema } from "../../lib/schemas/easy-eda-json-schema"
import rawEasy from "../assets/C124375.raweasy.json"

test("preserves angled SMT pad rotations, bottom pad/text layers, and courtyard rect ccw_rotation", () => {
  const cloned = structuredClone(rawEasy)
  cloned.packageDetail.dataStr.shape = [
    "PAD~RECT~-10~0~4~8~2~~1~0~-12 -4 -8 -4 -8 4 -12 4~45~~~0~~Y",
    "PAD~OVAL~10~0~4~8~1~~2~0~~30~~~0~~Y",
    "PAD~RECT~0~10~4~8~1~~3~0~-2 6 2 6 2 14 -2 14~-90~~~0~~Y",
    "RECT~-10~-5~20~10~14~gge1~30~1~none",
    "TEXT~C~0~0~4~15~~4~~default~BTM",
  ]

  const parsed = EasyEdaJsonSchema.parse(cloned)
  const circuitJson = convertEasyEdaJsonToCircuitJson(parsed, {
    shouldRecenter: true,
  })

  const smtPads = su(circuitJson).pcb_smtpad.list()
  expect(smtPads).toHaveLength(3)

  expect(smtPads[0]?.shape).toBe("rotated_rect")
  if (smtPads[0]?.shape === "rotated_rect") {
    expect(smtPads[0].ccw_rotation).toBe(45)
    expect(smtPads[0].layer).toBe("bottom")
    expect(smtPads[0].width).toBeCloseTo(1.016, 4)
    expect(smtPads[0].height).toBeCloseTo(2.032, 4)
  }

  expect(smtPads[1]?.shape).toBe("rotated_pill")
  if (smtPads[1]?.shape === "rotated_pill") {
    expect(smtPads[1].ccw_rotation).toBe(30)
    expect(smtPads[1].layer).toBe("top")
    expect(smtPads[1].radius).toBeCloseTo(0.508, 4)
  }

  expect(smtPads[2]?.shape).toBe("rect")
  if (smtPads[2]?.shape === "rect") {
    expect(smtPads[2].width).toBeCloseTo(2.032, 4)
    expect(smtPads[2].height).toBeCloseTo(1.016, 4)
  }

  const courtyardRects = su(circuitJson).pcb_courtyard_rect.list()
  expect(courtyardRects).toHaveLength(1)
  expect(courtyardRects[0]?.ccw_rotation).toBe(30)
  expect(courtyardRects[0]?.layer).toBe("bottom")

  const silkscreenTexts = su(circuitJson).pcb_silkscreen_text.list()
  const bottomText = silkscreenTexts.find((item) => item.text === "BTM")
  expect(bottomText?.layer).toBe("bottom")
  expect(bottomText?.ccw_rotation).toBe(15)
})
