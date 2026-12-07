import { expect, test } from "bun:test"
import { EasyEdaJsonSchema } from "lib/schemas/easy-eda-json-schema"
import { categoryValueContainsConnector } from "lib/websafe/convert-to-typescript-component/category-value-contains-connector"
import { isConnectorCategoryComponent } from "lib/websafe/convert-to-typescript-component/is-connector-category-component"
import jstHeaderRawEasy from "../assets/C160354.raweasy.json"
import tps2553RawEasy from "../assets/C55266.raweasy.json"

test.each([
  "Wire To Board / Wire To Wire Connector",
  "USB Connectors",
  "SIM Card Connectors",
  "Audio Connectors",
  "Battery Connectors",
  "D-Sub/DVI/HDMI Connectors",
  "Pre-ordered Connectors",
])("treats %s as a connector category", (category) => {
  expect(categoryValueContainsConnector(category)).toBe(true)
  expect(categoryValueContainsConnector([category])).toBe(true)
  expect(
    categoryValueContainsConnector({ parent: "Other", children: [category] }),
  ).toBe(true)
})

test.each([
  "Crystals",
  "Light Emitting Diodes (LED)",
  "Tactile Switches",
  "Power Distribution Switches",
  "TI MCU",
])("does not treat %s as a connector category", (category) => {
  expect(categoryValueContainsConnector(category)).toBe(false)
  expect(categoryValueContainsConnector([category])).toBe(false)
})

test("ignores absent and non-string categories", () => {
  expect(categoryValueContainsConnector(undefined)).toBe(false)
  expect(categoryValueContainsConnector(null)).toBe(false)
  expect(categoryValueContainsConnector(42)).toBe(false)
})

test("classifies imported parts by their category", () => {
  expect(
    isConnectorCategoryComponent(EasyEdaJsonSchema.parse(jstHeaderRawEasy)),
  ).toBe(true)
  expect(
    isConnectorCategoryComponent(EasyEdaJsonSchema.parse(tps2553RawEasy)),
  ).toBe(false)
})
