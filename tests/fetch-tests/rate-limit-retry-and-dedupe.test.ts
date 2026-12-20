import { describe, expect, it } from "bun:test"
import { fetchEasyEDAComponent } from "lib/websafe/fetch-easyeda-json"
import diode from "../assets/C8598.raweasy.json"

const searchSuccessResponse = (partNumber: string, uuid = diode.uuid) =>
  Response.json({
    success: true,
    result: {
      lists: {
        lcsc: [
          {
            uuid,
            dataStr: { head: { c_para: { "Supplier Part": partNumber } } },
          },
        ],
      },
    },
  })

const componentSuccessResponse = () =>
  Response.json({
    success: true,
    result: diode,
  })

describe("fetchEasyEDAComponent rate-limit retry/backoff and in-flight deduplication", () => {
  it("retries transient HTTP 403 and HTTP 429 search responses and succeeds once EasyEDA recovers", async () => {
    const attempts: string[] = []
    let searchCalls = 0

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new Request(input, init).url
      attempts.push(url)
      if (url.includes("/api/components/search")) {
        searchCalls += 1
        if (searchCalls === 1) {
          return new Response("<html>403 Forbidden</html>", { status: 403 })
        }
        if (searchCalls === 2) {
          return new Response("Too Many Requests", {
            status: 429,
            headers: { "Retry-After": "0.01" },
          })
        }
        return searchSuccessResponse("C8598")
      }
      return componentSuccessResponse()
    }

    const result = await fetchEasyEDAComponent("C8598", {
      fetch: mockFetch as unknown as typeof globalThis.fetch,
      includeModelMetadata: false,
      maxRetries: 2,
      initialRetryDelayMs: 5,
    })

    expect(result).toEqual(diode)
    expect(searchCalls).toBe(3)
    expect(attempts).toHaveLength(4)
  })

  it("retries transient HTTP 403 on component-details GET without repeating the search POST", async () => {
    let searchCalls = 0
    let detailCalls = 0

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new Request(input, init).url
      if (url.includes("/api/components/search")) {
        searchCalls += 1
        return searchSuccessResponse("C8598")
      }
      detailCalls += 1
      if (detailCalls === 1) {
        return new Response("<html>403 Forbidden</html>", { status: 403 })
      }
      return componentSuccessResponse()
    }

    const result = await fetchEasyEDAComponent("C8598", {
      fetch: mockFetch as unknown as typeof globalThis.fetch,
      includeModelMetadata: false,
      maxRetries: 2,
      initialRetryDelayMs: 5,
    })

    expect(result).toEqual(diode)
    expect(searchCalls).toBe(1)
    expect(detailCalls).toBe(2)
  })

  it("does not retry non-rate-limit HTTP 500 or missing component errors", async () => {
    let calls500 = 0
    const fetch500 = async () => {
      calls500 += 1
      return new Response("Internal Server Error", { status: 500 })
    }

    await expect(
      fetchEasyEDAComponent("C8598", {
        fetch: fetch500 as unknown as typeof globalThis.fetch,
        includeModelMetadata: false,
        maxRetries: 3,
        initialRetryDelayMs: 5,
      }),
    ).rejects.toThrow(/HTTP 500/)
    expect(calls500).toBe(1)

    let callsMismatch = 0
    const fetchMismatch = async () => {
      callsMismatch += 1
      return searchSuccessResponse("C85980", "wrong-uuid")
    }

    await expect(
      fetchEasyEDAComponent("C8598", {
        fetch: fetchMismatch as unknown as typeof globalThis.fetch,
        includeModelMetadata: false,
        maxRetries: 3,
        initialRetryDelayMs: 5,
      }),
    ).rejects.toThrow('No exact EasyEDA component match for "C8598"')
    expect(callsMismatch).toBe(1)
  })

  it("deduplicates concurrent in-flight fetches for the same part and allows fresh calls after settlement", async () => {
    let networkCalls = 0
    let releaseSearch!: () => void
    const searchGate = new Promise<void>((resolve) => {
      releaseSearch = resolve
    })

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new Request(input, init).url
      networkCalls += 1
      if (url.includes("/api/components/search")) {
        await searchGate
        return searchSuccessResponse("C8598")
      }
      return componentSuccessResponse()
    }

    const typedFetch = mockFetch as unknown as typeof globalThis.fetch
    const firstPromise = fetchEasyEDAComponent("C8598", {
      fetch: typedFetch,
      includeModelMetadata: false,
      initialRetryDelayMs: 5,
    })
    const secondPromise = fetchEasyEDAComponent(" c8598 ", {
      fetch: typedFetch,
      includeModelMetadata: false,
      initialRetryDelayMs: 5,
    })

    releaseSearch()
    const [firstResult, secondResult] = await Promise.all([
      firstPromise,
      secondPromise,
    ])

    expect(firstResult).toEqual(diode)
    expect(secondResult).toEqual(diode)
    expect(firstResult).not.toBe(secondResult)
    // 1 search POST + 1 component GET shared across both concurrent callers
    expect(networkCalls).toBe(2)

    // After settlement, a subsequent call executes a fresh request cleanly
    const thirdResult = await fetchEasyEDAComponent("C8598", {
      fetch: typedFetch,
      includeModelMetadata: false,
      initialRetryDelayMs: 5,
    })
    expect(thirdResult).toEqual(diode)
    expect(networkCalls).toBe(4)
  })
})
