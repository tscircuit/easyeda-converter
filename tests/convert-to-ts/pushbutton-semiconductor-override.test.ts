import { expect, test } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { convertBetterEasyToTsx } from "lib/websafe/convert-to-typescript-component"
import { categoryValueContainsPushbutton } from "lib/websafe/convert-to-typescript-component/category-value-contains-pushbutton"
import { isPushbuttonCategoryComponent } from "lib/websafe/convert-to-typescript-component/is-pushbutton-category-component"
import c5184526RawEasy from "../assets/C5184526.raweasy.json"
import tps2553RawEasy from "../assets/C55266.raweasy.json"

test.each([
  "Power Distribution Switches",
  "PMIC - Pushbutton On/Off Controllers",
  "Load Switches",
  "Analog-Switch",
  "Switch ICs",
  "Reset Supervisor Circuit",
])("does not treat %s metadata as a mechanical pushbutton", (category) => {
  expect(categoryValueContainsPushbutton(category)).toBe(false)
  expect(
    categoryValueContainsPushbutton(["Push Button Switches", category]),
  ).toBe(false)
  expect(
    categoryValueContainsPushbutton({
      parent: "Tactile Switches",
      children: [category],
    }),
  ).toBe(false)
})

test("semiconductor metadata overrides pushbutton mentions in IC descriptions", async () => {
  const betterEasy = EasyEdaJsonSchema.parse(tps2553RawEasy)
  betterEasy.description =
    "Single-channel power-distribution switch with pushbutton enable"
  betterEasy._objMetadata = {
    bounds: { min: { x: -1, y: -1, z: 0 }, max: { x: 1, y: 1, z: 1 } },
  }

  expect(isPushbuttonCategoryComponent(betterEasy)).toBe(false)
  const generatedTsx = await convertBetterEasyToTsx({ betterEasy })
  expect(generatedTsx).toContain("<chip")
  expect(generatedTsx).not.toContain("<pushbutton")

  const mechanicalPushbutton = EasyEdaJsonSchema.parse(c5184526RawEasy)
  expect(isPushbuttonCategoryComponent(mechanicalPushbutton)).toBe(true)
})
