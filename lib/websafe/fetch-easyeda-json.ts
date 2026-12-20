import type { RawEasyEdaJson } from "../schemas/easy-eda-json-schema"
import { getModelCdnUrl } from "./get-model-cdn-url"
import { parseEasyEdaSearchResponse } from "./parse-easyeda-search-response"

type ModelBounds = {
  min: { x: number; y: number; z: number }
  max: { x: number; y: number; z: number }
}

export interface FetchEasyEDAComponentOptions {
  fetch?: typeof globalThis.fetch
  includeModelMetadata?: boolean
  /** Maximum retry attempts when EasyEDA rate-limits (HTTP 403 or 429). Defaults to 2. */
  maxRetries?: number
  /** Initial backoff delay in milliseconds before retrying rate-limited requests. Defaults to 150. */
  initialRetryDelayMs?: number
}

const DEFAULT_MAX_RETRIES = 2
const DEFAULT_INITIAL_RETRY_DELAY_MS = 150
const MAX_RETRY_DELAY_MS = 5_000

const inFlightComponentFetches = new WeakMap<
  typeof globalThis.fetch,
  Map<string, Promise<RawEasyEdaJson>>
>()

const isEasyEdaRateLimitStatus = (status: number): boolean =>
  status === 403 || status === 429

const sleep = (ms: number): Promise<void> =>
  ms <= 0
    ? Promise.resolve()
    : new Promise((resolve) => setTimeout(resolve, ms))

const parseRetryAfterMs = (retryAfterHeader: string | null): number | null => {
  if (!retryAfterHeader) return null
  const trimmed = retryAfterHeader.trim()
  if (!trimmed) return null

  const seconds = Number(trimmed)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1_000, MAX_RETRY_DELAY_MS)
  }

  const parsedDateMs = Date.parse(trimmed)
  if (Number.isFinite(parsedDateMs)) {
    const deltaMs = Math.max(0, parsedDateMs - Date.now())
    return Math.min(deltaMs, MAX_RETRY_DELAY_MS)
  }

  return null
}

const getRetryDelayMs = (
  response: Response,
  attempt: number,
  initialRetryDelayMs: number,
): number => {
  const retryAfterMs = parseRetryAfterMs(response.headers?.get("retry-after"))
  if (retryAfterMs !== null) return retryAfterMs
  return Math.min(initialRetryDelayMs * 2 ** attempt, MAX_RETRY_DELAY_MS)
}

const fetchWithRateLimitRetry = async (
  requestFn: () => Promise<Response>,
  {
    maxRetries,
    initialRetryDelayMs,
  }: {
    maxRetries: number
    initialRetryDelayMs: number
  },
): Promise<Response> => {
  const normalizedMaxRetries = Number.isFinite(maxRetries)
    ? Math.max(0, Math.floor(maxRetries))
    : DEFAULT_MAX_RETRIES
  const normalizedBaseDelayMs = Number.isFinite(initialRetryDelayMs)
    ? Math.max(0, initialRetryDelayMs)
    : DEFAULT_INITIAL_RETRY_DELAY_MS

  for (let attempt = 0; ; attempt++) {
    const response = await requestFn()
    if (
      !isEasyEdaRateLimitStatus(response.status) ||
      attempt >= normalizedMaxRetries
    ) {
      return response
    }
    const delayMs = getRetryDelayMs(response, attempt, normalizedBaseDelayMs)
    await sleep(delayMs)
  }
}

const getModelUuidFromRawPackageDetail = (result: RawEasyEdaJson) => {
  const shapes = result.packageDetail?.dataStr?.shape
  if (!Array.isArray(shapes)) return null

  for (const shape of shapes) {
    if (typeof shape !== "string" || !shape.startsWith("SVGNODE~")) continue

    const svgNodeJson = shape.slice("SVGNODE~".length)
    try {
      const svgNode = JSON.parse(svgNodeJson)
      const modelUuid = svgNode?.attrs?.uuid
      if (typeof modelUuid === "string" && modelUuid.length > 0) {
        return modelUuid
      }
    } catch {}
  }

  return null
}

const parseObjBounds = (objText: string): ModelBounds | null => {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY
  let vertexCount = 0

  for (const line of objText.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed.startsWith("v ")) continue

    const [, xStr, yStr, zStr] = trimmed.split(/\s+/, 4)
    const x = Number(xStr)
    const y = Number(yStr)
    const z = Number(zStr)

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      continue
    }

    vertexCount += 1
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    minZ = Math.min(minZ, z)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
    maxZ = Math.max(maxZ, z)
  }

  if (vertexCount === 0) return null

  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
  }
}

const performFetchEasyEDAComponent = async (
  jlcpcbPartNumber: string,
  {
    fetch,
    includeModelMetadata,
    maxRetries,
    initialRetryDelayMs,
  }: Required<FetchEasyEDAComponentOptions>,
): Promise<RawEasyEdaJson> => {
  const searchUrl = "https://easyeda.com/api/components/search"
  const componentUrl = (uuid: string) =>
    `https://easyeda.com/api/components/${uuid}?version=6.4.7&uuid=${uuid}&datastrid=`

  const searchHeaders = {
    authority: "easyeda.com",
    pragma: "no-cache",
    "cache-control": "no-cache",
    accept: "application/json, text/javascript, */*; q=0.01",
    "x-requested-with": "XMLHttpRequest",
    "user-agent":
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.88 Safari/537.36",
    "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
    origin: "https://easyeda.com",
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
    referer: "https://easyeda.com/editor",
    "accept-language": "cs,en;q=0.9,sk;q=0.8,en-GB;q=0.7",
    cookie: "<PUT your cookies here>",
  }

  const searchData = `type=3&doctype%5B%5D=2&uid=0819f05c4eef4c71ace90d822a990e87&returnListStyle=classifyarr&wd=${jlcpcbPartNumber}&version=6.4.7`

  // Perform the search request with bounded backoff on rate-limit responses
  const searchResponse = await fetchWithRateLimitRetry(
    () =>
      fetch(searchUrl, {
        method: "POST",
        headers: searchHeaders,
        body: searchData,
      }),
    { maxRetries, initialRetryDelayMs },
  )

  if (!searchResponse.ok) {
    if (isEasyEdaRateLimitStatus(searchResponse.status)) {
      throw new Error(
        `EasyEDA API rate limit exceeded while searching for "${jlcpcbPartNumber}" (HTTP ${searchResponse.status}). EasyEDA rate-limits by IP — the part number is likely fine. Wait ~2 minutes and try again.`,
      )
    }
    throw new Error(
      `Failed to search for the component (HTTP ${searchResponse.status})`,
    )
  }

  const searchComponents = parseEasyEdaSearchResponse(
    await searchResponse.json(),
    jlcpcbPartNumber,
  )

  const requestedPartNumber = jlcpcbPartNumber.trim().toUpperCase()
  const bestMatchComponent = searchComponents.find((component) => {
    const candidatePartNumbers = [
      component.dataStr?.head?.c_para?.["Supplier Part"],
      component.lcsc?.number,
      component.szlcsc?.number,
    ]

    return candidatePartNumbers.some(
      (partNumber) =>
        typeof partNumber === "string" &&
        partNumber.trim().toUpperCase() === requestedPartNumber,
    )
  })

  if (!bestMatchComponent) {
    throw new Error(
      `No exact EasyEDA component match for "${jlcpcbPartNumber}"`,
    )
  }

  const componentUUID = bestMatchComponent.uuid

  // Perform the component fetch request with bounded backoff on rate-limit responses
  const componentResponse = await fetchWithRateLimitRetry(
    () =>
      fetch(componentUrl(componentUUID), {
        method: "GET",
        headers: {
          ...searchHeaders,
          referer: `https://easyeda.com/editor?uuid=${componentUUID}`,
        },
      }),
    { maxRetries, initialRetryDelayMs },
  )

  if (!componentResponse.ok) {
    if (isEasyEdaRateLimitStatus(componentResponse.status)) {
      throw new Error(
        `EasyEDA API rate limit exceeded while fetching "${jlcpcbPartNumber}" (HTTP ${componentResponse.status}). EasyEDA rate-limits by IP — the part number is likely fine. Wait ~2 minutes and try again.`,
      )
    }
    throw new Error(
      `Failed to fetch the component details (HTTP ${componentResponse.status})`,
    )
  }

  const componentResult = await componentResponse.json()
  const result = componentResult.result as RawEasyEdaJson

  if (includeModelMetadata) {
    const modelUuid = getModelUuidFromRawPackageDetail(result)
    const partNumber = result.lcsc?.number

    if (modelUuid && partNumber) {
      try {
        const objUrl = getModelCdnUrl({
          easyedaModelUuid: modelUuid,
          easyedaPartNumber: partNumber,
        })
        const objResponse = await fetchWithRateLimitRetry(() => fetch(objUrl), {
          maxRetries,
          initialRetryDelayMs,
        })
        if (objResponse.ok) {
          const objText = await objResponse.text()
          const bounds = parseObjBounds(objText)
          if (bounds) {
            ;(
              result as RawEasyEdaJson & {
                _objMetadata?: { bounds: ModelBounds }
              }
            )._objMetadata = { bounds }
          }
        }
      } catch (error) {
        console.error(
          `Error fetching model metadata for ${jlcpcbPartNumber}:`,
          error,
        )
      }
    }
  }

  return result
}

export async function fetchEasyEDAComponent(
  jlcpcbPartNumber: string,
  {
    fetch = globalThis.fetch,
    includeModelMetadata = true,
    maxRetries = DEFAULT_MAX_RETRIES,
    initialRetryDelayMs = DEFAULT_INITIAL_RETRY_DELAY_MS,
  }: FetchEasyEDAComponentOptions = {},
): Promise<RawEasyEdaJson> {
  const resolvedOptions: Required<FetchEasyEDAComponentOptions> = {
    fetch,
    includeModelMetadata,
    maxRetries,
    initialRetryDelayMs,
  }

  if (typeof fetch !== "function") {
    return performFetchEasyEDAComponent(jlcpcbPartNumber, resolvedOptions)
  }

  let pendingByKey = inFlightComponentFetches.get(fetch)
  if (!pendingByKey) {
    pendingByKey = new Map()
    inFlightComponentFetches.set(fetch, pendingByKey)
  }

  const normalizedPartNumber = jlcpcbPartNumber.trim().toUpperCase()
  const dedupeKey = `${normalizedPartNumber}:${Boolean(includeModelMetadata)}`
  const existingInFlight = pendingByKey.get(dedupeKey)
  if (existingInFlight) {
    return structuredClone(await existingInFlight)
  }

  const inFlight = performFetchEasyEDAComponent(
    jlcpcbPartNumber,
    resolvedOptions,
  ).finally(() => {
    pendingByKey.delete(dedupeKey)
  })
  pendingByKey.set(dedupeKey, inFlight)

  return structuredClone(await inFlight)
}

// Usage example
// fetchEasyEDAComponent("C558438")
//   .then((component) => console.log(component))
//   .catch((error) => console.error(error))
