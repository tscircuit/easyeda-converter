import { describe, expect, test } from "bun:test"
import {
  type BetterEasyEdaJson,
  EasyEdaJsonSchema,
} from "lib/schemas/easy-eda-json-schema"
import { getEasyEdaCadModelPlacement } from "lib/websafe/get-easyeda-cad-model-placement"
import { getCadModelOffsetMmFromBounds } from "lib/websafe/get-easyeda-cad-placement-helpers"
import audioJackRawEasy from "./assets/C18185602.raweasy.json"
import chipRawEasy from "./assets/C393941.raweasy.json"

const cloneChipWithoutMetadata = (modelUuid: string): BetterEasyEdaJson => {
  const parsedChip = EasyEdaJsonSchema.parse(chipRawEasy)
  parsedChip._objMetadata = undefined
  for (const shape of parsedChip.packageDetail.dataStr.shape) {
    if (shape.type === "SVGNODE" && shape.svgData.attrs?.uuid) {
      shape.svgData.attrs.uuid = modelUuid
    }
  }
  return parsedChip
}

const getObjTextFromChipFixture = (): string => {
  const parsedChip = EasyEdaJsonSchema.parse(chipRawEasy)
  const bounds = parsedChip._objMetadata?.bounds
  if (!bounds) {
    throw new Error("Expected fixture to include _objMetadata.bounds")
  }
  return [
    `v ${bounds.min.x} ${bounds.min.y} ${bounds.min.z}`,
    `v ${bounds.max.x} ${bounds.max.y} ${bounds.max.z}`,
  ].join("\n")
}

const createMockObjFetch = (
  responses: Array<Response | Error>,
): { fetch: typeof globalThis.fetch; getCallCount: () => number } => {
  let callCount = 0
  const fetchFn: typeof globalThis.fetch = Object.assign(
    async () => {
      const nextItem = responses[Math.min(callCount, responses.length - 1)]
      callCount += 1
      if (nextItem instanceof Error) {
        throw nextItem
      }
      return nextItem!.clone()
    },
    {
      preconnect: () => {},
    },
  )
  return {
    fetch: fetchFn,
    getCallCount: () => callCount,
  }
}

describe("getCadModelOffsetMmFromBounds", () => {
  test("derives XY placement from explicit bounds even when _objMetadata is missing", () => {
    const withMetadata = EasyEdaJsonSchema.parse(chipRawEasy)
    const bounds = withMetadata._objMetadata?.bounds

    if (!bounds) {
      throw new Error("Expected fixture to include _objMetadata.bounds")
    }

    const withoutMetadata = structuredClone(withMetadata)
    delete withoutMetadata._objMetadata

    const offset = getCadModelOffsetMmFromBounds(withoutMetadata, bounds)

    expect(offset).not.toBeNull()
    expect(offset?.x).toBeCloseTo(-0.00003810000009707437, 12)
    expect(offset?.y).toBeCloseTo(2.4440268000000516, 12)
  })

  test("rebases XY against recentered footprint bounds", () => {
    const betterEasy = EasyEdaJsonSchema.parse(audioJackRawEasy)
    const bounds = betterEasy._objMetadata?.bounds

    if (!bounds) {
      throw new Error("Expected fixture to include _objMetadata.bounds")
    }

    const offset = getCadModelOffsetMmFromBounds(betterEasy, bounds, {
      footprintBoundsCenterMm: {
        x: 1008.338979,
        y: 763.28397,
      },
    })

    expect(offset).not.toBeNull()
    expect(offset?.x).toBeCloseTo(1.383957099999975, 12)
    expect(offset?.y).toBeCloseTo(-0.0050000000000001155, 12)
  })
})

describe("getEasyEdaCadModelPlacement", () => {
  test("recomputes footprint placement when reusing cached OBJ bounds across distinct footprints", async () => {
    const objText = getObjTextFromChipFixture()
    const mockObjFetch = createMockObjFetch([
      new Response(objText, { status: 200 }),
    ])

    const firstFootprint = cloneChipWithoutMetadata("shared-model-uuid")
    const shiftedFootprint = cloneChipWithoutMetadata("shared-model-uuid")
    shiftedFootprint.packageDetail.dataStr.head.x += 100

    const firstPlacement = await getEasyEdaCadModelPlacement(firstFootprint, {
      fetch: mockObjFetch.fetch,
    })
    const secondPlacement = await getEasyEdaCadModelPlacement(
      shiftedFootprint,
      {
        fetch: mockObjFetch.fetch,
      },
    )

    expect(mockObjFetch.getCallCount()).toBe(1)
    expect(firstPlacement).not.toBeNull()
    expect(secondPlacement).not.toBeNull()

    const expectedSecondOffset = getCadModelOffsetMmFromBounds(
      shiftedFootprint,
      firstPlacement!.bounds,
    )
    expect(expectedSecondOffset).not.toBeNull()
    expect(secondPlacement?.positionXMm).toBeCloseTo(
      expectedSecondOffset!.x,
      12,
    )
    expect(secondPlacement?.positionYMm).toBeCloseTo(
      expectedSecondOffset!.y,
      12,
    )
    expect(
      Math.hypot(
        secondPlacement!.positionXMm - firstPlacement!.positionXMm,
        secondPlacement!.positionYMm - firstPlacement!.positionYMm,
      ),
    ).toBeCloseTo(25.4, 6)
  })

  test("evicts failed OBJ fetches so subsequent placement calls retry", async () => {
    const objText = getObjTextFromChipFixture()
    const mockRetryFetch = createMockObjFetch([
      new Response("upstream unavailable", { status: 503 }),
      new Response(objText, { status: 200 }),
    ])

    const chipFootprint = cloneChipWithoutMetadata("retry-model-uuid")

    const failedPlacement = await getEasyEdaCadModelPlacement(chipFootprint, {
      fetch: mockRetryFetch.fetch,
    })
    const retriedPlacement = await getEasyEdaCadModelPlacement(chipFootprint, {
      fetch: mockRetryFetch.fetch,
    })

    expect(failedPlacement).toBeNull()
    expect(mockRetryFetch.getCallCount()).toBe(2)
    expect(retriedPlacement).not.toBeNull()
    expect(retriedPlacement?.bounds.min).toBeDefined()
  })
})
