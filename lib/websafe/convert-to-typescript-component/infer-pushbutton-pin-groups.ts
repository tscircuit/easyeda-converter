import type { SourcePort } from "circuit-json"
import type { BetterEasyEdaJson } from "lib/schemas/easy-eda-json-schema"
import type { SingleLetterShape } from "lib/schemas/single-letter-shape-schema"
import { parseEasyEdaPathCommands } from "lib/utils/parse-easyeda-path-commands"

const pointKey = ({ x, y }: { x: number; y: number }) => `${x},${y}`

const getPinBodyEndpoint = (
  pin: Extract<SingleLetterShape, { type: "PIN" }>,
) => {
  const commands = parseEasyEdaPathCommands(pin.path)
  if (commands?.length !== 2) return undefined
  const [move, stem] = commands
  const [x, y] = move.arguments
  if (move.arguments.length !== 2 || x !== pin.x || y !== pin.y) {
    return undefined
  }
  const axis = stem.command.toLowerCase()
  if ((axis !== "h" && axis !== "v") || stem.arguments.length !== 1) {
    return undefined
  }
  const endpoint = { x, y }
  const coordinate = axis === "h" ? "x" : "y"
  const offset = stem.command === axis ? endpoint[coordinate] : 0
  const position = offset + stem.arguments[0]
  if (!Number.isFinite(position) || position === endpoint[coordinate]) {
    return undefined
  }
  endpoint[coordinate] = position
  return endpoint
}

export const inferPushbuttonPinGroups = (
  betterEasy: BetterEasyEdaJson,
  sourcePorts: readonly SourcePort[],
): number[][] | undefined => {
  const shapes = betterEasy.dataStr.shape
  const pins = shapes.filter((shape) => shape.type === "PIN")
  const pads = betterEasy.packageDetail.dataStr.shape.filter(
    (shape) => shape.type === "PAD",
  )
  if (pins.length !== 4 || pads.length !== 4 || sourcePorts.length !== 4) {
    return undefined
  }

  const logicalPinByPad = new Map<string, number>()
  for (const [index, pad] of pads.entries()) {
    const padNumber = String(pad.number).trim()
    const port = sourcePorts.find(
      (element) => element.source_port_id === `source_port_${index + 1}`,
    )
    const logicalPin = port?.pin_number
    if (
      !padNumber ||
      logicalPinByPad.has(padNumber) ||
      logicalPin === undefined
    ) {
      return undefined
    }
    logicalPinByPad.set(padNumber, logicalPin)
  }

  const logicalPinByEndpoint = new Map<string, number>()
  for (const pin of pins) {
    const logicalPin = logicalPinByPad.get(String(pin.pinNumber).trim())
    const endpoint = getPinBodyEndpoint(pin)
    if (pin.visibility !== "show" || logicalPin === undefined || !endpoint) {
      return undefined
    }
    const key = pointKey(endpoint)
    if (logicalPinByEndpoint.has(key)) return undefined
    logicalPinByEndpoint.set(key, logicalPin)
  }

  // A direct line between two pin stems denotes one permanent terminal.
  // Accept only two disjoint pairs. Other strokes can be switch artwork.
  const pairs: number[][] = []
  for (const shape of shapes) {
    if (shape.type !== "POLYLINE" || shape.points.length !== 2) continue
    const first = logicalPinByEndpoint.get(pointKey(shape.points[0]))
    const second = logicalPinByEndpoint.get(pointKey(shape.points[1]))
    if (first === undefined || second === undefined || first === second)
      continue
    pairs.push([Math.min(first, second), Math.max(first, second)])
  }
  if (pairs.length !== 2 || new Set(pairs.flat()).size !== 4) return undefined
  return pairs.sort((a, b) => a[0] - b[0])
}
