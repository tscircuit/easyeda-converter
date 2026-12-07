import { expect, it } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertBetterEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import { runTscircuitCode } from "tscircuit"
import connectorRawEasy from "../assets/C160354.raweasy.json"

/**
 * C160354 is a JST PH wire-to-board header (B4B-PH-SM4-TB). JLCPCB files it
 * under a connector category, so it is imported as a connector.
 */
it("a part JLCPCB categorizes as a connector is imported as a connector", async () => {
  const betterEasy = EasyEdaJsonSchema.parse(connectorRawEasy)

  expect(betterEasy.tags).toMatchInlineSnapshot(`
    [
      "Wire To Board / Wire To Wire Connector",
    ]
  `)

  const result = await convertBetterEasyToTsx({ betterEasy })

  // The import line and the element the generated component is built from.
  expect(
    result
      .split("\n")
      .filter((line) => /^import type|^\s*<(chip|connector)\b/.test(line))
      .map((line) => line.trim()),
  ).toMatchInlineSnapshot(`
    [
      "import type { ConnectorProps } from "@tscircuit/props"",
      "<connector",
    ]
  `)

  const circuitJson = await runTscircuitCode(result)
  expect(
    circuitJson
      .filter((element) => element.type === "source_component")
      .map((element) => element.ftype),
  ).toMatchInlineSnapshot(`
    [
      "simple_connector",
    ]
  `)
})
