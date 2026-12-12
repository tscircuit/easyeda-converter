import { mil2mm } from "@tscircuit/mm"
import { type PcbSmtPad, pcb_smtpad } from "circuit-json"
import type { z } from "zod"
import type { PadSchema } from "../schemas/package-detail-shape-schema"
import { mil10ToMm } from "./easyeda-unit-to-mm"

const BOTTOM_COPPER_LAYER = 2

export const createEasyEdaPcbSmtPad = ({
  index,
  pad,
  pcbPortHints,
}: {
  index: number
  pad: z.infer<typeof PadSchema>
  pcbPortHints: string[]
}): PcbSmtPad => {
  const padLayer: "top" | "bottom" =
    pad.layermask === BOTTOM_COPPER_LAYER ? "bottom" : "top"
  const commonProps = {
    type: "pcb_smtpad" as const,
    pcb_smtpad_id: `pcb_smtpad_${index + 1}`,
    layer: padLayer,
    port_hints: pcbPortHints,
    pcb_component_id: "pcb_component_1",
    pcb_port_id: `pcb_port_${index + 1}`,
  }

  if (pad.shape === "POLYGON") {
    return pcb_smtpad.parse({
      ...commonProps,
      shape: "polygon",
      points: (pad.points ?? []).map((p) => ({
        x: mil10ToMm(p.x),
        y: mil10ToMm(p.y),
      })),
    })
  }

  const padWidth = mil2mm(pad.width)
  const padHeight = mil2mm(pad.height)
  const x = mil2mm(pad.center.x)
  const y = mil2mm(pad.center.y)

  if (pad.shape === "ELLIPSE") {
    return pcb_smtpad.parse({
      ...commonProps,
      shape: "circle",
      x,
      y,
      radius: Math.min(padWidth, padHeight) / 2,
    })
  }

  const normalizedRotationDegrees = ((pad.rotation % 360) + 360) % 360
  const isAxisAligned = normalizedRotationDegrees % 90 === 0
  const isQuarterTurn =
    normalizedRotationDegrees === 90 || normalizedRotationDegrees === 270
  const rectSize = isQuarterTurn
    ? { width: padHeight, height: padWidth }
    : { width: padWidth, height: padHeight }

  if (pad.shape === "RECT") {
    return pcb_smtpad.parse(
      isAxisAligned
        ? { ...commonProps, shape: "rect", x, y, ...rectSize }
        : {
            ...commonProps,
            shape: "rotated_rect",
            x,
            y,
            width: padWidth,
            height: padHeight,
            ccw_rotation: normalizedRotationDegrees,
          },
    )
  }

  if (pad.shape === "OVAL") {
    const pillRadius = Math.min(padWidth, padHeight) / 2
    return pcb_smtpad.parse(
      isAxisAligned
        ? {
            ...commonProps,
            shape: "pill",
            x,
            y,
            ...rectSize,
            radius: pillRadius,
          }
        : {
            ...commonProps,
            shape: "rotated_pill",
            x,
            y,
            width: padWidth,
            height: padHeight,
            radius: pillRadius,
            ccw_rotation: normalizedRotationDegrees,
          },
    )
  }

  throw new Error(`unknown pad.shape: "${pad.shape}"`)
}
