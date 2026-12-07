import { expect, it } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertBetterEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import connectorRawEasy from "../assets/C160354.raweasy.json"

it("reproduces C160354, a JLCPCB connector, as a generic chip", async () => {
  const betterEasy = EasyEdaJsonSchema.parse(connectorRawEasy)
  expect(betterEasy.tags).toEqual(["Wire To Board / Wire To Wire Connector"])

  const result = await convertBetterEasyToTsx({ betterEasy })

  expect(result).toContain('import type { ChipProps } from "@tscircuit/props"')
  expect(result).toContain("<chip")
  expect(result).not.toContain("<connector")
})
