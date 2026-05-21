// Hat SVG geometry builder.
// Produces all paths needed to render the hat in front view.
// Viewport: 600×500 px, hat centred at (300, 280).

import type { HatEditorState } from "../model/types";

export const HAT_VIEWPORT = { width: 600, height: 500, centerX: 300 };
const PX = 5; // px per cm

type HatGeometry = {
  viewport: typeof HAT_VIEWPORT;
  // Crown: dome / pointed / flat top
  crownPath: string;
  crownBounds: { minY: number; maxY: number };
  // Body: main knit tube
  bodyPath: string;
  bodyBounds: { minX: number; maxX: number; minY: number; maxY: number };
  // Brim / cuff band
  brimPath: string | null;
  brimBounds: { minX: number; maxX: number; minY: number; maxY: number } | null;
  // Fold crease line (for fold brim style)
  foldLinePath: string | null;
  // Outline for stroke
  outlinePath: string;
  // Half-circumference width in px (body width)
  halfWidthPx: number;
  // Vertical extent
  topY: number;
  brimBottomY: number;
};

export const buildHatGeometry = (state: HatEditorState): HatGeometry => {
  const { measurements, crownStyle, brimStyle } = state;
  const CX = HAT_VIEWPORT.centerX;

  const halfCircPx = (measurements.headCircumference / 2) * PX;
  const bodyHeightPx = measurements.height * PX;
  const brimHeightPx = measurements.brimHeight * PX;

  // Hat bottom anchor (base of body / top of brim)
  const bodyBottomY = 370;
  const bodyTopY = bodyBottomY - bodyHeightPx;

  // --- Crown ---
  let crownTopY: number;
  let crownPath: string;

  if (crownStyle === "flat") {
    // Flat top: just a rect cap
    crownTopY = bodyTopY;
    crownPath = `M ${CX - halfCircPx} ${bodyTopY} L ${CX + halfCircPx} ${bodyTopY}`;
  } else if (crownStyle === "pointed") {
    // Pointed crown: triangle with rounded shoulders
    const peakY = bodyTopY - halfCircPx * 0.44;
    crownTopY = peakY;
    const sl = halfCircPx * 0.55;
    crownPath = [
      `M ${CX - halfCircPx} ${bodyTopY}`,
      `C ${CX - halfCircPx + sl} ${bodyTopY} ${CX - 18} ${peakY + 6} ${CX} ${peakY}`,
      `C ${CX + 18} ${peakY + 6} ${CX + halfCircPx - sl} ${bodyTopY} ${CX + halfCircPx} ${bodyTopY}`,
    ].join(" ");
  } else {
    // Rounded crown (default): smooth dome
    const domeH = halfCircPx * 0.55;
    const peakY = bodyTopY - domeH;
    crownTopY = peakY;
    const cp = halfCircPx * 0.48;
    crownPath = [
      `M ${CX - halfCircPx} ${bodyTopY}`,
      `C ${CX - halfCircPx} ${bodyTopY - cp} ${CX - 22} ${peakY} ${CX} ${peakY}`,
      `C ${CX + 22} ${peakY} ${CX + halfCircPx} ${bodyTopY - cp} ${CX + halfCircPx} ${bodyTopY}`,
    ].join(" ");
  }

  // --- Body ---
  const bodyPath = [
    `M ${CX - halfCircPx} ${bodyTopY}`,
    `L ${CX - halfCircPx} ${bodyBottomY}`,
    `L ${CX + halfCircPx} ${bodyBottomY}`,
    `L ${CX + halfCircPx} ${bodyTopY}`,
  ].join(" ");

  const bodyBounds = {
    minX: CX - halfCircPx,
    maxX: CX + halfCircPx,
    minY: bodyTopY,
    maxY: bodyBottomY,
  };

  // --- Brim / cuff ---
  let brimPath: string | null = null;
  let brimBounds: HatGeometry["brimBounds"] = null;
  let foldLinePath: string | null = null;
  let brimBottomY = bodyBottomY;

  if (brimStyle !== "none" && brimHeightPx > 0) {
    let brimL = CX - halfCircPx;
    let brimR = CX + halfCircPx;

    if (brimStyle === "brim") {
      // Structural brim: slightly wider and stiff
      brimL = CX - halfCircPx * 1.12;
      brimR = CX + halfCircPx * 1.12;
    }

    brimBottomY = bodyBottomY + brimHeightPx;
    brimPath = [
      `M ${brimL} ${bodyBottomY}`,
      `L ${brimL} ${brimBottomY}`,
      `L ${brimR} ${brimBottomY}`,
      `L ${brimR} ${bodyBottomY}`,
      `Z`,
    ].join(" ");
    brimBounds = { minX: brimL, maxX: brimR, minY: bodyBottomY, maxY: brimBottomY };

    if (brimStyle === "fold" && brimHeightPx >= 14) {
      // Fold crease at the midpoint of the brim
      const foldY = bodyBottomY + brimHeightPx / 2;
      foldLinePath = `M ${brimL + 4} ${foldY} L ${brimR - 4} ${foldY}`;
    }
  }

  // --- Composite outline for the whole hat ---
  const outlineParts: string[] = [];
  if (crownStyle !== "flat") {
    outlineParts.push(crownPath);
    outlineParts.push(`L ${CX + halfCircPx} ${bodyBottomY}`);
  } else {
    outlineParts.push(`M ${CX - halfCircPx} ${bodyTopY}`);
    outlineParts.push(`L ${CX - halfCircPx} ${bodyBottomY}`);
    outlineParts.push(`L ${CX + halfCircPx} ${bodyBottomY}`);
    outlineParts.push(`L ${CX + halfCircPx} ${bodyTopY}`);
  }

  if (brimPath) {
    const brimL = CX - (brimStyle === "brim" ? halfCircPx * 1.12 : halfCircPx);
    const brimR = CX + (brimStyle === "brim" ? halfCircPx * 1.12 : halfCircPx);
    outlineParts.push(`L ${brimR} ${brimBottomY}`);
    outlineParts.push(`L ${brimL} ${brimBottomY}`);
  }
  outlineParts.push("Z");

  return {
    viewport: HAT_VIEWPORT,
    crownPath,
    crownBounds: { minY: crownTopY!, maxY: bodyTopY },
    bodyPath,
    bodyBounds,
    brimPath,
    brimBounds,
    foldLinePath,
    outlinePath: outlineParts.join(" "),
    halfWidthPx: halfCircPx,
    topY: crownTopY!,
    brimBottomY,
  };
};
