import { describe, expect, test } from "bun:test"
import { computeCenterOffset } from "../lib/compute-center-offset"
import {
  calculateCenter,
  generateArcPathWithMid,
  getArcLength,
} from "../lib/math/arc-utils"
import type { BetterEasyEdaJson } from "../lib/schemas/easy-eda-json-schema"

describe("arc-utils three-point arc geometry", () => {
  test("calculateCenter handles horizontal chords without NaN", () => {
    const center = calculateCenter(
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
    )
    expect(center.x).toBeCloseTo(1, 9)
    expect(center.y).toBeCloseTo(1, 9)
  })

  test("generateArcPathWithMid follows clockwise midpoints", () => {
    const start = { x: 1, y: 0 }
    const mid = { x: 0, y: -1 }
    const end = { x: -1, y: 0 }

    const path = generateArcPathWithMid(start, mid, end, 4)
    const middlePoint = path[2]!
    expect(middlePoint.x).toBeCloseTo(0, 9)
    expect(middlePoint.y).toBeCloseTo(-1, 9)
  })

  test("getArcLength computes true length for clockwise arcs instead of complementary major arc", () => {
    const start = { x: 1, y: 0 }
    const mid = { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
    const end = { x: 0, y: -1 }

    expect(getArcLength(start, mid, end)).toBeCloseTo(Math.PI / 2, 9)
  })
})

describe("computeCenterOffset empty pads guard", () => {
  test("returns { x: 0, y: 0 } instead of NaN when package has no PAD shapes", () => {
    const padlessPackage = {
      packageDetail: {
        dataStr: {
          shape: [],
        },
      },
    } as unknown as BetterEasyEdaJson

    expect(computeCenterOffset(padlessPackage)).toEqual({ x: 0, y: 0 })
  })
})
