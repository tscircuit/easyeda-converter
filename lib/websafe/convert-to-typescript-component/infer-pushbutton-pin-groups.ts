import type { SourcePort } from "circuit-json"
import type { BetterEasyEdaJson } from "lib/schemas/easy-eda-json-schema"
import { parseEasyEdaPathCommands } from "lib/utils/parse-easyeda-path-commands"

const pointKey = ({ x, y }: { x: number; y: number }) => `${x},${y}`

export const inferPushbuttonPinGroups = (
  easyeda: BetterEasyEdaJson,
  sourcePorts: readonly SourcePort[],
): number[][] | undefined => {
  const shapes = easyeda.dataStr.shape
  const pins = shapes.filter((shape) => shape.type === "PIN")
  const pads = easyeda.packageDetail.dataStr.shape.filter(
    (shape) => shape.type === "PAD",
  )
  if (pins.length !== 4 || pads.length !== 4 || sourcePorts.length !== 4)
    return undefined

  // The converter emits source ports in footprint pad order.
  const portByPad = new Map(
    pads.map((pad, index) => [
      String(pad.number).trim(),
      sourcePorts[index].pin_number,
    ]),
  )
  const portByTip = new Map<string, number>()
  for (const pin of pins) {
    const port = portByPad.get(String(pin.pinNumber).trim())
    const path = parseEasyEdaPathCommands(pin.path)
    if (port === undefined || pin.visibility !== "show" || path?.length !== 2)
      return undefined

    const [move, stem] = path
    const [x, y] = move.arguments
    if (
      move.arguments.length !== 2 ||
      x !== pin.x ||
      y !== pin.y ||
      stem.arguments.length !== 1 ||
      !/^[hv]$/i.test(stem.command)
    )
      return undefined

    const tip = { x, y }
    const axis = stem.command.toLowerCase() === "h" ? "x" : "y"
    const offset = /^[hv]$/.test(stem.command) ? tip[axis] : 0
    tip[axis] = offset + stem.arguments[0]
    if (!Number.isFinite(tip[axis]) || tip[axis] === pin[axis]) return undefined
    portByTip.set(pointKey(tip), port)
  }

  const groups: number[][] = []
  for (const shape of shapes) {
    if (shape.type !== "POLYLINE" || shape.points.length !== 2) continue
    const [a, b] = shape.points.map((point) => portByTip.get(pointKey(point)))
    if (a !== undefined && b !== undefined && a !== b)
      groups.push(a < b ? [a, b] : [b, a])
  }
  if (groups.length !== 2 || new Set(groups.flat()).size !== 4) return undefined
  return groups.sort((a, b) => a[0] - b[0])
}
