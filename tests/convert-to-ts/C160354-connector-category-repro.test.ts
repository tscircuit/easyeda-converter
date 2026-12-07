import { expect, it } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertBetterEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import { runTscircuitCode } from "tscircuit"
import connectorRawEasy from "../assets/C160354.raweasy.json"

it("converts C160354, a JLCPCB connector, to a connector", async () => {
  const betterEasy = EasyEdaJsonSchema.parse(connectorRawEasy)
  expect(betterEasy.tags).toEqual(["Wire To Board / Wire To Wire Connector"])

  const result = await convertBetterEasyToTsx({ betterEasy })

  expect(result).toContain(
    'import type { ConnectorProps } from "@tscircuit/props"',
  )
  expect(result).toContain("<connector")
  expect(result).not.toContain("<chip")

  const circuitJson = await runTscircuitCode(result)
  expect(circuitJson).toContainEqual(
    expect.objectContaining({
      type: "source_component",
      ftype: "simple_connector",
    }),
  )
  expect(
    circuitJson.filter((element) => element.type.endsWith("_error")),
  ).toHaveLength(0)
})
