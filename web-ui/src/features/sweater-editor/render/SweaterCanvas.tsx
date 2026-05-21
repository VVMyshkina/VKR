import { useMemo } from "react";
import { SWEATER_VIEWPORT, buildSweaterGeometry } from "../geometry/buildSweaterGeometry";
import type { Bounds, PatternPreset, SweaterEditorState, SweaterPart, TrimPatternKind, YarnProfile } from "../model/types";

// SVG renderer редактора. Сейчас он отвечает за фронтальный вид и fallback для
// объёмного просмотра, если WebGL-контекст недоступен.

type SweaterCanvasProps = {
  state: SweaterEditorState;
  onSelectPart: (part: SweaterPart) => void;
};

type Panel = "body" | "sleeve-left" | "sleeve-right" | "collar" | "detail";
type DepthMode = "near" | "far" | "neutral" | "shadow";
type TrimTarget = "hem" | "cuffs" | "neckline";

const hexToRgb = (hex: string) => {
  if (hex.startsWith("rgb")) {
    const values = hex.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
    return { r: values[0] ?? 0, g: values[1] ?? 0, b: values[2] ?? 0 };
  }
  const value = hex.replace("#", "");
  const normalized = value.length === 3 ? value.split("").map((item) => item + item).join("") : value;
  const numeric = Number.parseInt(normalized, 16);
  return { r: (numeric >> 16) & 255, g: (numeric >> 8) & 255, b: numeric & 255 };
};

const rgba = (hex: string, alpha: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const mix = (baseHex: string, targetHex: string, amount: number) => {
  const base = hexToRgb(baseHex);
  const target = hexToRgb(targetHex);
  const blend = (from: number, to: number) => Math.round(from + (to - from) * amount);
  return `rgb(${blend(base.r, target.r)}, ${blend(base.g, target.g)}, ${blend(base.b, target.b)})`;
};

const colorToken = {
  white: "#ffffff",
  deepInk: "#432a47",
} as const;

// Все textureFamily используют один и тот же единичный SVG-элемент V-петли
// (knit-stitch-tile.svg), но с разным масштабом через tileScale.
// tileScale определяет визуальный размер одной петли на модели.
const textureFamilyConfig = {
  "merino-fine": {
    asset: "/textures/knit-stitch-tile.svg",
    tileScale: 0.5,     // мелкая петля — тонкая пряжа
    opacity: 0.72,
    proceduralOpacity: 0.20,  // повышено: узор петли теперь заметен
    blur: 0,
    contrastSlope: 1.08,
  },
  "wool-balanced": {
    asset: "/textures/knit-stitch-tile.svg",
    tileScale: 0.65,    // средняя петля
    opacity: 0.78,
    proceduralOpacity: 0.24,
    blur: 0,
    contrastSlope: 1.2,
  },
  "alpaca-halo": {
    asset: "/textures/knit-stitch-tile.svg",
    tileScale: 0.8,     // крупнее, пушистая
    opacity: 0.62,
    proceduralOpacity: 0.14,  // меньше: ворс сглаживает рельеф
    blur: 0.4,
    contrastSlope: 0.96,
  },
  "bulky-loft": {
    asset: "/textures/knit-stitch-tile.svg",
    tileScale: 1.0,     // крупная петля
    opacity: 0.80,
    proceduralOpacity: 0.22,
    blur: 0.15,
    contrastSlope: 1.18,
  },
  "roving-heavy": {
    asset: "/textures/knit-stitch-tile.svg",
    tileScale: 1.3,     // очень крупная петля — толстая пряжа
    opacity: 0.85,
    proceduralOpacity: 0.28,
    blur: 0.2,
    contrastSlope: 1.28,
  },
} as const;

const getZonePattern = (state: SweaterEditorState, panel: Panel) => {
  if (panel === "sleeve-left" || panel === "sleeve-right") {
    return state.pattern.zones.sleeves;
  }
  if (panel === "collar") {
    return state.pattern.zones.collar;
  }
  return state.pattern.zones.body;
};

const getTexturePatternId = (panel: Panel) => `texture-${panel}`;
const getDetailPatternId = (panel: Panel, preset: SweaterEditorState["pattern"]["zones"]["body"]["preset"]) =>
  `detail-${panel}-${preset}`;
const getTrimTexturePatternId = (trim: TrimTarget) => `texture-trim-${trim}`;
const getTrimDetailPatternId = (trim: TrimTarget, pattern: SweaterEditorState["pattern"]["trims"]["hem"]["pattern"]) =>
  `detail-trim-${trim}-${pattern}`;
// Размер тайла текстуры теперь рассчитывается из tileScale в textureFamilyConfig

// Physical reference sizes kept for documentation (not used in screen rendering):
// knit cell ≈ 0.72 cm, rib cell ≈ 0.58 cm, fuzz cell ≈ 1.45 cm

// Возвращает SVG-содержимое одной плитки вязки. Плитка затем используется в
// <pattern>, чтобы любые path-поверхности могли получить одинаковую фактуру.
const renderPatternTile = (
  patternKind: PatternPreset | TrimPatternKind,
  yarn: YarnProfile,
  cellWidth: number,
  cellHeight: number,
) => {
  const strokeOpacity = 0.3 + yarn.contrast * 0.5;
  const lightOpacity = Math.min(strokeOpacity + 0.14, 0.78);
  const shadowOpacity = strokeOpacity * 0.48;
  const isRib =
    patternKind === "decorative-rib" ||
    patternKind === "rib-1x1" ||
    patternKind === "rib-2x2" ||
    patternKind === "english-rib";

  if (isRib) {
    const columnGap = cellWidth * 0.34;
    const secondaryGap = patternKind === "rib-2x2" ? cellWidth * 0.16 : cellWidth * 0.34;
    return (
      <g>
        <path
          d={`M ${(cellWidth * 0.22).toFixed(2)} 0 L ${(cellWidth * 0.22).toFixed(2)} ${cellHeight}
              M ${(cellWidth * 0.22 + secondaryGap).toFixed(2)} 0 L ${(cellWidth * 0.22 + secondaryGap).toFixed(2)} ${cellHeight}
              M ${(cellWidth * 0.22 + columnGap * 2).toFixed(2)} 0 L ${(cellWidth * 0.22 + columnGap * 2).toFixed(2)} ${cellHeight}`}
          stroke={`rgba(255,255,255,${lightOpacity})`}
          strokeWidth={cellWidth * 0.1}
          strokeLinecap="round"
        />
        <path
          d={`M ${(cellWidth * 0.06).toFixed(2)} 0 L ${(cellWidth * 0.06).toFixed(2)} ${cellHeight}
              M ${(cellWidth * 0.06 + columnGap).toFixed(2)} 0 L ${(cellWidth * 0.06 + columnGap).toFixed(2)} ${cellHeight}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cellWidth * 0.07}
        />
      </g>
    );
  }

  if (patternKind === "pearl") {
    const r = cellWidth * 0.18;
    return (
      <g>
        <circle cx={cellWidth * 0.3} cy={cellHeight * 0.3} r={r} fill={`rgba(255,255,255,${lightOpacity})`} />
        <circle cx={cellWidth * 0.7} cy={cellHeight * 0.7} r={r * 0.95} fill={`rgba(255,255,255,${lightOpacity * 0.9})`} />
        <circle cx={cellWidth * 0.25} cy={cellHeight * 0.72} r={r * 0.7} fill={`rgba(0,0,0,${shadowOpacity})`} />
        <circle cx={cellWidth * 0.75} cy={cellHeight * 0.28} r={r * 0.7} fill={`rgba(0,0,0,${shadowOpacity * 0.9})`} />
      </g>
    );
  }

  if (patternKind === "cable") {
    return (
      <g>
        <path
          d={`M ${(cellWidth * 0.2).toFixed(2)} 0
              C ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.35).toFixed(2)}
                ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.65).toFixed(2)}
                ${(cellWidth * 0.2).toFixed(2)} ${cellHeight}
              M ${(cellWidth * 0.8).toFixed(2)} 0
              C ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.35).toFixed(2)}
                ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.65).toFixed(2)}
                ${(cellWidth * 0.8).toFixed(2)} ${cellHeight}`}
          stroke={`rgba(255,255,255,${lightOpacity + 0.06})`}
          strokeWidth={cellWidth * 0.14}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={`M ${(cellWidth * 0.5).toFixed(2)} 0 C ${(cellWidth * 0.35).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)} ${(cellWidth * 0.65).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)} ${(cellWidth * 0.5).toFixed(2)} ${cellHeight}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cellWidth * 0.07}
          fill="none"
        />
      </g>
    );
  }

  if (patternKind === "diamonds-honeycomb") {
    return (
      <g>
        <path
          d={`M ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.06).toFixed(2)}
              L ${(cellWidth * 0.92).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}
              L ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.94).toFixed(2)}
              L ${(cellWidth * 0.08).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}
              Z`}
          stroke={`rgba(255,255,255,${lightOpacity})`}
          strokeWidth={cellWidth * 0.07}
          fill="none"
          strokeLinejoin="round"
        />
        <path
          d={`M ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.06).toFixed(2)}
              L ${(cellWidth * 0.08).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}
              M ${(cellWidth * 0.92).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}
              L ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.94).toFixed(2)}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cellWidth * 0.05}
          fill="none"
        />
      </g>
    );
  }

  if (patternKind === "jacquard") {
    const block = cellWidth * 0.26;
    return (
      <g>
        <rect x={cellWidth * 0.12} y={cellHeight * 0.12} width={block} height={block} rx={block * 0.18} fill={`rgba(255,255,255,${lightOpacity})`} />
        <rect x={cellWidth * 0.62} y={cellHeight * 0.62} width={block} height={block} rx={block * 0.18} fill={`rgba(255,255,255,${lightOpacity * 0.86})`} />
        <path
          d={`M ${(cellWidth * 0.52).toFixed(2)} ${(cellHeight * 0.2).toFixed(2)} L ${(cellWidth * 0.82).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}
              M ${(cellWidth * 0.82).toFixed(2)} ${(cellHeight * 0.2).toFixed(2)} L ${(cellWidth * 0.52).toFixed(2)} ${(cellHeight * 0.5).toFixed(2)}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cellWidth * 0.055}
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (patternKind === "lace") {
    const r = cellWidth * 0.18;
    return (
      <g>
        <circle cx={cellWidth * 0.5} cy={cellHeight * 0.42} r={r} fill="none" stroke={`rgba(255,255,255,${lightOpacity})`} strokeWidth={cellWidth * 0.07} />
        <circle cx={cellWidth * 0.5} cy={cellHeight * 0.42} r={r * 0.52} fill={`rgba(0,0,0,${shadowOpacity * 1.2})`} />
        <path
          d={`M ${(cellWidth * 0.18).toFixed(2)} ${(cellHeight * 0.88).toFixed(2)}
              Q ${(cellWidth * 0.5).toFixed(2)} ${(cellHeight * 0.64).toFixed(2)} ${(cellWidth * 0.82).toFixed(2)} ${(cellHeight * 0.88).toFixed(2)}`}
          stroke={`rgba(255,255,255,${lightOpacity * 0.8})`}
          strokeWidth={cellWidth * 0.055}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    );
  }

  const vBottom = cellHeight * 0.62;
  return (
    <g>
      <path
        d={`M 0 ${vBottom.toFixed(2)} L ${(cellWidth * 0.5).toFixed(2)} 0 L ${cellWidth} ${vBottom.toFixed(2)}
            M 0 ${cellHeight} L ${(cellWidth * 0.5).toFixed(2)} ${(vBottom * 0.55 + cellHeight * 0.45).toFixed(2)} L ${cellWidth} ${cellHeight}`}
        stroke={`rgba(255,255,255,${lightOpacity})`}
        strokeWidth={cellWidth * 0.09}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={`M 0 ${vBottom.toFixed(2)} L ${(cellWidth * 0.5).toFixed(2)} 0 L ${cellWidth} ${vBottom.toFixed(2)}`}
        stroke={`rgba(0,0,0,${shadowOpacity})`}
        strokeWidth={Math.max(0.8, cellWidth * 0.065)}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        transform={`translate(0 ${(cellHeight * 0.12).toFixed(2)})`}
      />
    </g>
  );
};

// Универсальный слой заливки ткани: цвет, полосы/color-block, петли, fuzz,
// key-light, ambient rim и sheen. Он не знает о форме детали, только о clipPath.
const FabricFill: React.FC<{
  clipId: string;
  bounds: Bounds;
  state: SweaterEditorState;
  yarn: YarnProfile;
  panel: Panel;
  depth: DepthMode;
  stripeAxisAngleDeg?: number;
}> = ({ clipId, bounds, state, yarn, panel, depth, stripeAxisAngleDeg = 90 }) => {
  const edgePadding = 40;
  const width = bounds.maxX - bounds.minX + edgePadding * 2;
  const height = bounds.maxY - bounds.minY + edgePadding * 2;
  const x = bounds.minX - edgePadding;
  const y = bounds.minY - edgePadding;
  const isSleevePanel = panel === "sleeve-left" || panel === "sleeve-right";
  const zonePattern = getZonePattern(state, panel);
  const textureConfig = textureFamilyConfig[yarn.textureFamily];
  const detailPatternId = getDetailPatternId(panel, zonePattern.preset);
  const texturePatternId = getTexturePatternId(panel);
  const isHorizontalStripe = zonePattern.stripeDirection === "horizontal";
  const stripeFillRatio = zonePattern.stripeWidth / 100;
  const stripeCover = Math.hypot(width, height) + edgePadding * 4;
  const stripeX = x + width / 2 - stripeCover / 2;
  const stripeY = y + height / 2 - stripeCover / 2;
  const stripeRotation = isHorizontalStripe ? stripeAxisAngleDeg + 90 : stripeAxisAngleDeg - 90;

  // Light overlay: near = full brightness, far = dimmed, shadow = dark-only
  // Значения снижены на 30% чтобы текстура пряжи проступала сквозь освещение
  let lightOverlayOpacity =
    depth === "near" ? 0.7 : depth === "far" ? 0.38 : depth === "shadow" ? 0.14 : 0.56;
  // Ambient/AO rim: мягче, чтобы не забивать текстуру
  let ambientOpacity =
    depth === "near" ? 0.28 : depth === "far" ? 0.52 : depth === "shadow" ? 0.72 : 0.36;
  let sheenOpacity =
    depth === "near" ? 0.7 : depth === "far" ? 0.2 : depth === "shadow" ? 0.0 : 0.5;

  // У рукавов общий sheen-клин давал ложную "белую дыру" на середине панели.
  // Оставляем мягкий объём, но сильно ослабляем блик, особенно во фронте.
  if (isSleevePanel) {
    lightOverlayOpacity *= state.view === "front" ? 0.68 : 0.78;
    ambientOpacity *= 0.9;
    sheenOpacity *= state.view === "front" ? 0.12 : 0.18;
  }

  return (
    <g clipPath={`url(#${clipId})`}>
      <rect x={x} y={y} width={width} height={height} fill={zonePattern.primaryColor} />
      {zonePattern.colorMode === "stripes" &&
        Array.from({ length: Math.max(2, zonePattern.stripeCount) }).map((_, index) => {
          const count = Math.max(2, zonePattern.stripeCount);
          const stripeExtent = stripeCover / count;
          return (
            <rect
              key={`${clipId}-stripe-${index}`}
              x={isHorizontalStripe ? stripeX : stripeX + index * stripeExtent}
              y={isHorizontalStripe ? stripeY + index * stripeExtent : stripeY}
              width={isHorizontalStripe ? stripeCover : stripeExtent * stripeFillRatio}
              height={isHorizontalStripe ? stripeExtent * stripeFillRatio : stripeCover}
              fill={index % 2 === 0 ? zonePattern.secondaryColor : "transparent"}
              opacity={index % 2 === 0 ? 0.94 : 0}
              transform={`rotate(${stripeRotation.toFixed(2)} ${x + width / 2} ${y + height / 2})`}
            />
          );
        })}
      {zonePattern.colorMode === "color-block" && (
        <>
          <rect x={x} y={y} width={width} height={height * 0.36} fill={zonePattern.secondaryColor} opacity={0.96} />
          <rect x={x} y={y + height * 0.36} width={width} height={height * 0.1} fill={zonePattern.accentColor} opacity={0.22} />
        </>
      )}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={`url(#${texturePatternId})`}
        filter={`url(#texture-filter-${yarn.textureFamily})`}
        opacity={textureConfig.opacity + yarn.contrast * 0.08}
      />
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={`url(#${detailPatternId})`}
        opacity={Math.min(0.72, textureConfig.proceduralOpacity + yarn.contrast * 0.22)}
      />
      {yarn.fuzz > 0.1 && (
        <rect x={x} y={y} width={width} height={height} fill="url(#fuzz-pattern)" opacity={yarn.fuzz * 0.55} />
      )}
      {depth !== "shadow" && (
        <rect x={x} y={y} width={width} height={height} fill="url(#global-key-light)" opacity={lightOverlayOpacity} />
      )}
      <rect x={x} y={y} width={width} height={height} fill="url(#global-ambient-rim)" opacity={ambientOpacity} />
      {depth !== "shadow" && yarn.stiffness > 0.14 && (
        <rect x={x} y={y} width={width} height={height} fill="url(#global-sheen)" opacity={sheenOpacity * (0.4 + yarn.stiffness * 0.6)} />
      )}
    </g>
  );
};

// Подсветка выбранной части поверх SVG path.
const TrimFill: React.FC<{
  clipId: string;
  bounds: Bounds;
  state: SweaterEditorState;
  yarn: YarnProfile;
  trim: TrimTarget;
  depth: DepthMode;
}> = ({ clipId, bounds, state, yarn, trim, depth }) => {
  const edgePadding = 20;
  const width = bounds.maxX - bounds.minX + edgePadding * 2;
  const height = bounds.maxY - bounds.minY + edgePadding * 2;
  const x = bounds.minX - edgePadding;
  const y = bounds.minY - edgePadding;
  const trimPattern = state.pattern.trims[trim];
  const textureConfig = textureFamilyConfig[yarn.textureFamily];
  const detailPatternId = getTrimDetailPatternId(trim, trimPattern.pattern);
  const texturePatternId = getTrimTexturePatternId(trim);
  const lightOverlayOpacity =
    depth === "near" ? 0.82 : depth === "far" ? 0.46 : depth === "shadow" ? 0.18 : 0.58;

  return (
    <g clipPath={`url(#${clipId})`}>
      <rect x={x} y={y} width={width} height={height} fill={trimPattern.primaryColor} />
      {trimPattern.pattern !== "none" ? (
        <>
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            fill={`url(#${texturePatternId})`}
            filter={`url(#texture-filter-${yarn.textureFamily})`}
            opacity={Math.max(0.24, textureConfig.opacity - 0.04)}
          />
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            fill={`url(#${detailPatternId})`}
            opacity={0.28 + yarn.contrast * 0.18}
          />
          <rect x={x} y={y} width={width} height={height} fill={rgba(trimPattern.secondaryColor, 0.14)} />
        </>
      ) : null}
      {depth !== "shadow" ? (
        <rect x={x} y={y} width={width} height={height} fill="url(#global-key-light)" opacity={lightOverlayOpacity} />
      ) : null}
      <rect x={x} y={y} width={width} height={height} fill="url(#global-ambient-rim)" opacity={depth === "shadow" ? 0.84 : 0.36} />
    </g>
  );
};

const SelectionOverlay: React.FC<{ path: string; active: boolean }> = ({ path, active }) =>
  active ? (
    <path
      d={path}
      fill="none"
      stroke="rgba(255,255,255,0.88)"
      strokeWidth="3.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      filter="url(#selection-glow)"
      pointerEvents="none"
    />
  ) : null;

// Основной SVG canvas: строит geometry из state, объявляет defs/clipPath/patterns
// и рисует части изделия в порядке, который обеспечивает корректную окклюзию.
export const SweaterCanvas: React.FC<SweaterCanvasProps> = ({ state, onSelectPart }) => {
  const geometry = useMemo(() => buildSweaterGeometry(state), [state]);
  const yarn = state.derived.selectedYarn;
  const bodyPattern = state.pattern.zones.body;
  const collarPattern = state.pattern.zones.collar;
  const hemTrim = state.pattern.trims.hem;
  const necklineTrim = state.pattern.trims.neckline;
  const hasSeparateCollar = state.collarStyle === "mock-neck" || state.collarStyle === "turtleneck";
  const collarFillPanel: Panel = hasSeparateCollar ? "collar" : "body";
  const edgeStroke = mix(bodyPattern.primaryColor, colorToken.deepInk, 0.45 + yarn.contrast * 0.3);
  const softEdgeStroke = mix(bodyPattern.primaryColor, colorToken.deepInk, 0.22 + yarn.contrast * 0.16);
  const seamStroke = mix(bodyPattern.primaryColor, colorToken.white, 0.3);
  const sleeveJoinStroke = mix(bodyPattern.primaryColor, state.pattern.zones.sleeves.primaryColor, 0.48);
  const frontOutlineWidth = state.view === "front" ? 10 : 5.5;
  const bodyOutlineWidth = state.view === "front" ? 12 : 6.4;
  const contourStrokeWidth = state.view === "front" ? 2.2 : 1.4;
  const bodyContourStrokeWidth = state.view === "front" ? 2.4 : 1.5;
  const contactSeam = geometry.viewTransforms.bodySide === "left" ? geometry.body.leftSeamPath : geometry.body.rightSeamPath;
  const sleeveOrder =
    geometry.viewTransforms.nearSleeve === "left"
      ? (["right", "body", "left"] as const)
      : geometry.viewTransforms.nearSleeve === "right"
        ? (["left", "body", "right"] as const)
        : (["left", "right", "body"] as const);

  const { width: VW, height: VH, pxPerCm } = SWEATER_VIEWPORT;
  // Visual knit cell size: textureScale 16-22 → cells 14-18 px wide — min visible on screen
  const knitCell = 4 + yarn.textureScale * 0.65;
  const knitCellH = knitCell * 1.24;
  const ribCell = 3.5 + yarn.textureScale * 0.5;
  const fuzzCell = yarn.textureScale * 1.7;

  const sleeveLeftAngle = geometry.sleeves.left.axisAngleDeg - 90;
  const sleeveRightAngle = geometry.sleeves.right.axisAngleDeg - 90;

  const contrast = yarn.contrast;
  const stiffness = yarn.stiffness;
  const activeTexture = textureFamilyConfig[yarn.textureFamily];

  const sheenAngle = state.view === "three-quarter-right" ? -15 : state.view === "three-quarter-left" ? 15 : 0;
  // Key-light: map to actual garment area instead of full viewport edges
  const isQL = state.view === "three-quarter-left";
  const isQR = state.view === "three-quarter-right";
  // Light enters from upper-left for front/3/4-right, from upper-right for 3/4-left
  const klX1 = isQL ? VW * 0.40 : VW * 0.18;
  const klX2 = isQL ? VW * 0.82 : isQR ? VW * 0.68 : VW * 0.72;
  const klY1 = VH * 0.06;
  const klY2 = VH * 0.94;
  const rimCX = VW * 0.5 + (isQL ? VW * 0.16 : isQR ? -VW * 0.16 : VW * 0.04);
  const rimCY = VH * 0.74;
  const rimR = VW * 0.52;

  return (
    <div className="sweater-editor__canvas-frame">
      <svg
        className="sweater-editor__canvas-svg"
        viewBox={`0 0 ${geometry.viewport.width} ${geometry.viewport.height}`}
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Редактор модели свитера"
      >
        <defs>
          {/* Physical knit patterns — one tile per panel with tangent-aligned rotation */}
          {(["body", "sleeve-left", "sleeve-right", "collar"] as const).map((panel) => {
            const zonePattern = getZonePattern(state, panel);
            const rotate =
              panel === "sleeve-left"
                ? sleeveLeftAngle
                : panel === "sleeve-right"
                  ? sleeveRightAngle
                  : panel === "collar"
                    ? 90
                    : 0;
            // Размер тайла текстуры: единичный элемент петли (12x16) × tileScale × zoneScale
            const tileW = 12 * activeTexture.tileScale * zonePattern.textureScale;
            const tileH = 16 * activeTexture.tileScale * zonePattern.textureScale;
            return (
              <g key={panel}>
                <pattern
                  id={getTexturePatternId(panel)}
                  width={tileW}
                  height={tileH}
                  patternUnits="userSpaceOnUse"
                  patternTransform={`rotate(${rotate.toFixed(2)} ${VW / 2} ${VH / 2})`}
                >
                  <image
                    href={activeTexture.asset}
                    x="0"
                    y="0"
                    width={tileW}
                    height={tileH}
                    preserveAspectRatio="none"
                  />
                </pattern>
                <pattern
                  id={getDetailPatternId(panel, zonePattern.preset)}
                  width={knitCell}
                  height={knitCellH}
                  patternUnits="userSpaceOnUse"
                  patternTransform={`rotate(${rotate.toFixed(2)} ${VW / 2} ${VH / 2})`}
                >
                  <rect width={knitCell} height={knitCellH} fill="transparent" />
                  {renderPatternTile(zonePattern.preset, yarn, knitCell, knitCellH)}
                </pattern>
              </g>
            );
          })}
          {(["hem", "cuffs", "neckline"] as const).map((trim) => {
            const trimPattern = state.pattern.trims[trim];
            const trimTileW = 12 * activeTexture.tileScale * trimPattern.textureScale * 0.9;
            const trimTileH = 16 * activeTexture.tileScale * trimPattern.textureScale * 0.9;
            return (
              <g key={trim}>
                <pattern
                  id={getTrimTexturePatternId(trim)}
                  width={trimTileW}
                  height={trimTileH}
                  patternUnits="userSpaceOnUse"
                  patternTransform={`rotate(90 ${VW / 2} ${VH / 2})`}
                >
                  <image
                    href={activeTexture.asset}
                    x="0"
                    y="0"
                    width={trimTileW}
                    height={trimTileH}
                    preserveAspectRatio="none"
                  />
                </pattern>
                <pattern
                  id={getTrimDetailPatternId(trim, trimPattern.pattern)}
                  width={ribCell}
                  height={ribCell * 1.2}
                  patternUnits="userSpaceOnUse"
                  patternTransform={`rotate(90 ${VW / 2} ${VH / 2})`}
                >
                  <rect width={ribCell} height={ribCell * 1.2} fill="transparent" />
                  {renderPatternTile(trimPattern.pattern, yarn, ribCell, ribCell * 1.2)}
                </pattern>
              </g>
            );
          })}
          <pattern
            id="fuzz-pattern"
            width={fuzzCell}
            height={fuzzCell}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={fuzzCell * 0.22} cy={fuzzCell * 0.28} r={fuzzCell * 0.14} fill={`rgba(255,255,255,${Math.min(0.07 + yarn.fuzz * 0.18, 0.2)})`} />
            <circle cx={fuzzCell * 0.65} cy={fuzzCell * 0.62} r={fuzzCell * 0.18} fill={`rgba(255,255,255,${Math.min(0.05 + yarn.fuzz * 0.14, 0.17)})`} />
            <circle cx={fuzzCell * 0.82} cy={fuzzCell * 0.22} r={fuzzCell * 0.1} fill={`rgba(255,255,255,${Math.min(0.03 + yarn.fuzz * 0.1, 0.12)})`} />
          </pattern>

          {/* Global light rig — coherent across all panels, userSpaceOnUse.
              klX1/klX2 map to actual garment area so the full gradient range hits the fabric. */}
          <filter id={`texture-filter-${yarn.textureFamily}`} x="-8%" y="-8%" width="116%" height="116%">
            <feGaussianBlur stdDeviation={activeTexture.blur} />
            <feColorMatrix
              type="matrix"
              values="
                0.3333 0.3333 0.3333 0 0
                0.3333 0.3333 0.3333 0 0
                0.3333 0.3333 0.3333 0 0
                0 0 0 1 0
              "
            />
            <feComponentTransfer>
              <feFuncR type="linear" slope={activeTexture.contrastSlope} intercept="-0.08" />
              <feFuncG type="linear" slope={activeTexture.contrastSlope} intercept="-0.08" />
              <feFuncB type="linear" slope={activeTexture.contrastSlope} intercept="-0.08" />
            </feComponentTransfer>
          </filter>
          <linearGradient
            id="global-key-light"
            gradientUnits="userSpaceOnUse"
            x1={klX1}
            y1={klY1}
            x2={klX2}
            y2={klY2}
          >
            <stop offset="0%"  stopColor={rgba(colorToken.white, 0.38 + contrast * 0.12)} />
            <stop offset="30%" stopColor={rgba(colorToken.white, 0.16 + contrast * 0.06)} />
            <stop offset="56%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor={rgba(colorToken.deepInk, 0.24 + stiffness * 0.12)} />
          </linearGradient>
          <radialGradient
            id="global-ambient-rim"
            gradientUnits="userSpaceOnUse"
            cx={rimCX}
            cy={rimCY}
            r={rimR}
            fx={rimCX + (isQL ? VW * 0.02 : isQR ? -VW * 0.02 : 0)}
            fy={VH * 0.82}
          >
            <stop offset="0%"   stopColor={rgba(colorToken.deepInk, 0.34 + stiffness * 0.10)} />
            <stop offset="45%"  stopColor={rgba(colorToken.deepInk, 0.07)} />
            <stop offset="100%" stopColor="rgba(67,42,71,0)" />
          </radialGradient>
          <linearGradient
            id="global-sheen"
            gradientUnits="userSpaceOnUse"
            x1={VW / 2 - VW * 0.2}
            y1={VH * 0.15}
            x2={VW / 2 + VW * 0.25}
            y2={VH * 0.85}
            gradientTransform={`rotate(${sheenAngle} ${VW / 2} ${VH / 2})`}
          >
            <stop offset="38%" stopColor="rgba(255,255,255,0)" />
            <stop offset="48%" stopColor={rgba(colorToken.white, 0.06 + (1 - yarn.fuzz) * 0.14)} />
            <stop offset="53%" stopColor={rgba(colorToken.white, 0.12 + (1 - yarn.fuzz) * 0.22)} />
            <stop offset="58%" stopColor={rgba(colorToken.white, 0.06 + (1 - yarn.fuzz) * 0.14)} />
            <stop offset="68%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>

          {/* Cavity AO (armhole contact, under-collar). Strong near the seam, falloff outward. */}
          <radialGradient id="cavity-ao" gradientUnits="objectBoundingBox" cx="50%" cy="50%" r="62%">
            <stop offset="0%" stopColor={rgba(colorToken.deepInk, 0.48 + stiffness * 0.1)} />
            <stop offset="55%" stopColor={rgba(colorToken.deepInk, 0.14)} />
            <stop offset="100%" stopColor="rgba(67,42,71,0)" />
          </radialGradient>
          <radialGradient id="cavity-ao-dim" gradientUnits="objectBoundingBox" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor={rgba(colorToken.deepInk, 0.28)} />
            <stop offset="70%" stopColor={rgba(colorToken.deepInk, 0.06)} />
            <stop offset="100%" stopColor="rgba(67,42,71,0)" />
          </radialGradient>

          {/* Soft contact shadow for cuff interior / collar interior (backside-facing) */}
          <linearGradient id="interior-depth" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={rgba(colorToken.deepInk, 0.55)} />
            <stop offset="100%" stopColor={rgba(colorToken.deepInk, 0.3)} />
          </linearGradient>

          <filter id="selection-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor={rgba(bodyPattern.accentColor, 0.4)} />
          </filter>
          <filter id="fabric-normal" x="-5%" y="-5%" width="110%" height="110%">
            {/* Mesoscale bump via turbulence → lighting */}
            <feTurbulence type="fractalNoise" baseFrequency={0.9 / (pxPerCm * (0.6 + yarn.textureScale * 0.01))} numOctaves={2} seed="3" result="noise" />
            <feDiffuseLighting in="noise" lightingColor="white" surfaceScale={0.8 + yarn.stiffness * 1.2} diffuseConstant="1.1" result="bump">
              <feDistantLight azimuth={state.view === "three-quarter-right" ? 315 : state.view === "three-quarter-left" ? 225 : 270} elevation={60} />
            </feDiffuseLighting>
            <feComposite in="bump" in2="SourceGraphic" operator="in" result="bumpClipped" />
            <feBlend in="SourceGraphic" in2="bumpClipped" mode="multiply" />
          </filter>

          <clipPath id="body-clip">
            <path d={geometry.body.path} />
          </clipPath>
          {geometry.body.sidePlanePath ? (
            <clipPath id="body-side-clip">
              <path d={geometry.body.sidePlanePath} />
            </clipPath>
          ) : null}
          {geometry.body.shoulderPlanePath ? (
            <clipPath id="body-shoulder-clip">
              <path d={geometry.body.shoulderPlanePath} />
            </clipPath>
          ) : null}
          {geometry.body.shoulderRollPath ? (
            <clipPath id="body-shoulder-roll-clip">
              <path d={geometry.body.shoulderRollPath} />
            </clipPath>
          ) : null}
          {geometry.body.armholeShadowPath ? (
            <clipPath id="body-armhole-shadow-clip">
              <path d={geometry.body.armholeShadowPath} />
            </clipPath>
          ) : null}
          {geometry.body.underCollarShadowPath ? (
            <clipPath id="body-under-collar-shadow-clip">
              <path d={geometry.body.underCollarShadowPath} />
            </clipPath>
          ) : null}
          <clipPath id="collar-clip">
            <path d={geometry.collar.path} />
          </clipPath>
          {geometry.collar.bandSurfacePath ? (
            <clipPath id="collar-band-clip">
              <path d={geometry.collar.bandSurfacePath} />
            </clipPath>
          ) : null}
          {geometry.collar.interiorPath ? (
            <clipPath id="collar-interior-clip">
              <path d={geometry.collar.interiorPath} />
            </clipPath>
          ) : null}
          {geometry.details.accentPanels.map((item, index) => (
            <clipPath key={`accent-clip-${index}`} id={`accent-clip-${index}`}>
              <path d={item.path} />
            </clipPath>
          ))}
          {geometry.details.pockets.map((item, index) => (
            <clipPath key={`pocket-clip-${index}`} id={`pocket-clip-${index}`}>
              <path d={item.path} />
            </clipPath>
          ))}
        </defs>

        {sleeveOrder.map((layer) => {
          if (layer === "left") return renderSleeve(
            "left",
            geometry,
            state,
            yarn,
            {
              panelId: "sleeve-left",
              edgeStroke,
              softEdgeStroke,
              frontOutlineWidth,
              contourStrokeWidth,
              onSelectPart,
            },
          );
          if (layer === "right") return renderSleeve(
            "right",
            geometry,
            state,
            yarn,
            {
              panelId: "sleeve-right",
              edgeStroke,
              softEdgeStroke,
              frontOutlineWidth,
              contourStrokeWidth,
              onSelectPart,
            },
          );

          return (
            <g key="body-stack">
              {geometry.body.sidePlanePath && geometry.body.sidePlaneBounds ? (
                <g role="button" tabIndex={0} onClick={() => onSelectPart("body")}>
                  <FabricFill
                    clipId="body-side-clip"
                    bounds={geometry.body.sidePlaneBounds}
                    state={state}
                    yarn={yarn}
                    panel="body"
                    depth={geometry.viewTransforms.bodySide === "left" ? "shadow" : "far"}
                  />
                  <path
                    d={geometry.body.sidePlanePath}
                    fill={rgba(bodyPattern.accentColor, 0.04)}
                    stroke="none"
                    strokeLinejoin="round"
                  />
                  <SelectionOverlay path={geometry.body.sidePlanePath} active={state.activePart === "body"} />
                </g>
              ) : null}
              <g transform={geometry.viewTransforms.body}>
                <g role="button" tabIndex={0} onClick={() => onSelectPart("body")}>
                  <FabricFill
                    clipId="body-clip"
                    bounds={geometry.body.bounds}
                    state={state}
                    yarn={yarn}
                    panel="body"
                    depth={state.view === "front" ? "neutral" : "near"}
                  />
                  {state.details.hemRib && (
                    <g clipPath="url(#body-clip)">
                      <path d={geometry.body.hemRibPath} fill={hemTrim.primaryColor} />
                      <path d={geometry.body.hemRibPath} fill={`url(#${getTrimTexturePatternId("hem")})`} opacity={0.34} />
                      <path d={geometry.body.hemRibPath} fill={`url(#${getTrimDetailPatternId("hem", hemTrim.pattern)})`} opacity={0.32} />
                      <path d={geometry.body.hemRibPath} fill={rgba(hemTrim.secondaryColor, 0.16)} />
                      <path d={geometry.body.hemRibPath} fill="url(#global-key-light)" opacity={0.45} />
                    </g>
                  )}
                  {geometry.details.accentPanels.map((item, index) => (
                    <g key={`accent-${index}`} clipPath={`url(#accent-clip-${index})`}>
                      <rect
                        x={item.bounds.minX}
                        y={item.bounds.minY}
                        width={item.bounds.maxX - item.bounds.minX}
                        height={item.bounds.maxY - item.bounds.minY}
                        fill={state.details.accentPanelColor}
                        opacity={0.88}
                      />
                      <rect
                        x={item.bounds.minX}
                        y={item.bounds.minY}
                        width={item.bounds.maxX - item.bounds.minX}
                        height={item.bounds.maxY - item.bounds.minY}
                        fill={`url(#${getTexturePatternId("body")})`}
                        opacity={0.22}
                      />
                      <rect
                        x={item.bounds.minX}
                        y={item.bounds.minY}
                        width={item.bounds.maxX - item.bounds.minX}
                        height={item.bounds.maxY - item.bounds.minY}
                        fill={`url(#${getDetailPatternId("body", bodyPattern.preset)})`}
                        opacity={0.18}
                      />
                      <rect
                        x={item.bounds.minX}
                        y={item.bounds.minY}
                        width={item.bounds.maxX - item.bounds.minX}
                        height={item.bounds.maxY - item.bounds.minY}
                        fill="url(#global-key-light)"
                        opacity={0.65}
                      />
                    </g>
                  ))}
                  <path d={geometry.body.outlineStrokePath} fill="none" stroke={rgba(colorToken.white, state.view === "front" ? 0.22 : 0.12)} strokeWidth={bodyOutlineWidth} strokeLinejoin="round" />
                  <path d={geometry.body.outlineStrokePath} fill="none" stroke={state.view === "front" ? edgeStroke : softEdgeStroke} strokeWidth={bodyContourStrokeWidth} strokeLinejoin="round" />
                  {state.view !== "front" && (
                    <path d={contactSeam} fill="none" stroke={rgba(colorToken.deepInk, 0.07)} strokeWidth="3.2" strokeLinecap="round" />
                  )}
                  {state.view !== "front" && (
                    <>
                      <path d={geometry.body.leftSeamPath} fill="none" stroke={sleeveJoinStroke} strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={geometry.body.rightSeamPath} fill="none" stroke={sleeveJoinStroke} strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
                    </>
                  )}
                  {state.view !== "front" && (
                    <>
                      <path d={geometry.body.leftSeamPath} fill="none" stroke={rgba(seamStroke, 0.55)} strokeWidth="1.2" strokeLinecap="round" />
                      <path d={geometry.body.rightSeamPath} fill="none" stroke={rgba(seamStroke, 0.38)} strokeWidth="1.2" strokeLinecap="round" />
                    </>
                  )}
                  <SelectionOverlay path={geometry.body.path} active={state.activePart === "body"} />
                </g>
              </g>
              {/* Cavity AO under collar and at near armhole (painted over body front, below shoulder roll) */}
              {state.view !== "front" && geometry.body.underCollarShadowPath && geometry.body.underCollarShadowBounds ? (
                <g clipPath="url(#body-under-collar-shadow-clip)" pointerEvents="none">
                  <rect
                    x={geometry.body.underCollarShadowBounds.minX - 4}
                    y={geometry.body.underCollarShadowBounds.minY - 4}
                    width={geometry.body.underCollarShadowBounds.maxX - geometry.body.underCollarShadowBounds.minX + 8}
                    height={geometry.body.underCollarShadowBounds.maxY - geometry.body.underCollarShadowBounds.minY + 8}
                    fill="url(#cavity-ao)"
                    opacity={0.82}
                  />
                </g>
              ) : null}
              {state.view !== "front" && geometry.body.armholeShadowPath && geometry.body.armholeShadowBounds ? (
                <g clipPath="url(#body-armhole-shadow-clip)" pointerEvents="none">
                  <rect
                    x={geometry.body.armholeShadowBounds.minX - 4}
                    y={geometry.body.armholeShadowBounds.minY - 4}
                    width={geometry.body.armholeShadowBounds.maxX - geometry.body.armholeShadowBounds.minX + 8}
                    height={geometry.body.armholeShadowBounds.maxY - geometry.body.armholeShadowBounds.minY + 8}
                    fill="url(#cavity-ao)"
                    opacity={0.88}
                  />
                </g>
              ) : null}
              {geometry.body.shoulderPlanePath && geometry.body.shoulderPlaneBounds ? (
                <g role="button" tabIndex={0} onClick={() => onSelectPart("body")}>
                  <FabricFill
                    clipId="body-shoulder-clip"
                    bounds={geometry.body.shoulderPlaneBounds}
                    state={state}
                    yarn={yarn}
                    panel="body"
                    depth="near"
                  />
                  <path d={geometry.body.shoulderPlanePath} fill={rgba(bodyPattern.secondaryColor, 0.1)} stroke="none" />
                  <SelectionOverlay path={geometry.body.shoulderPlanePath} active={state.activePart === "body"} />
                </g>
              ) : null}
              {/* Soft shoulder roll — transition neck → shoulder → sleeve */}
              {geometry.body.shoulderRollPath && geometry.body.shoulderRollBounds ? (
                <g clipPath="url(#body-shoulder-roll-clip)" pointerEvents="none">
                  <rect
                    x={geometry.body.shoulderRollBounds.minX - 4}
                    y={geometry.body.shoulderRollBounds.minY - 4}
                    width={geometry.body.shoulderRollBounds.maxX - geometry.body.shoulderRollBounds.minX + 8}
                    height={geometry.body.shoulderRollBounds.maxY - geometry.body.shoulderRollBounds.minY + 8}
                    fill="url(#global-key-light)"
                    opacity={0.85}
                  />
                  <rect
                    x={geometry.body.shoulderRollBounds.minX - 4}
                    y={geometry.body.shoulderRollBounds.minY - 4}
                    width={geometry.body.shoulderRollBounds.maxX - geometry.body.shoulderRollBounds.minX + 8}
                    height={geometry.body.shoulderRollBounds.maxY - geometry.body.shoulderRollBounds.minY + 8}
                    fill="url(#global-sheen)"
                    opacity={0.55}
                  />
                </g>
              ) : null}
            </g>
          );
        })}

        {/* Crew/v-neck interior fill: body fabric visible through neckline opening in front view.
            In 3D views the existing interiorPath system handles this.
            interiorPath is undefined for nearSide==="none", so we need a separate front-only layer. */}
        {(state.collarStyle === "crew" || state.collarStyle === "v-neck") && state.view === "front" && geometry.body.necklineInteriorFrontPath ? (
          <g pointerEvents="none">
            {/* Opaque body-colour base fills the opening */}
            <path d={geometry.body.necklineInteriorFrontPath} fill={bodyPattern.primaryColor} />
            {/* Subtle texture echo so the fill looks like knit fabric, not a flat chip */}
            <path
              d={geometry.body.necklineInteriorFrontPath}
              fill={`url(#${getTexturePatternId("body")})`}
              opacity={0.14}
            />
            <path
              d={geometry.body.necklineInteriorFrontPath}
              fill={`url(#${getDetailPatternId("body", bodyPattern.preset)})`}
              opacity={0.10}
            />
            {/* Depth gradient: darker at top (far-away inside), lighter at the visible neckline edge */}
            <path d={geometry.body.necklineInteriorFrontPath} fill="url(#interior-depth)" opacity={0.62} />
          </g>
        ) : null}

        {/* Collar interior (back side visible behind outer silhouette) */}
        {geometry.collar.interiorPath && geometry.collar.interiorBounds ? (
          <g pointerEvents="none" clipPath="url(#collar-interior-clip)">
            {hasSeparateCollar ? (
              <>
                <rect
                  x={geometry.collar.interiorBounds.minX - 4}
                  y={geometry.collar.interiorBounds.minY - 4}
                  width={geometry.collar.interiorBounds.maxX - geometry.collar.interiorBounds.minX + 8}
                  height={geometry.collar.interiorBounds.maxY - geometry.collar.interiorBounds.minY + 8}
                  fill={rgba(collarPattern.primaryColor, 1)}
                />
                <rect
                  x={geometry.collar.interiorBounds.minX - 4}
                  y={geometry.collar.interiorBounds.minY - 4}
                  width={geometry.collar.interiorBounds.maxX - geometry.collar.interiorBounds.minX + 8}
                  height={geometry.collar.interiorBounds.maxY - geometry.collar.interiorBounds.minY + 8}
                  fill="url(#interior-depth)"
                  opacity={0.95}
                />
              </>
            ) : (
              <FabricFill
                clipId="collar-interior-clip"
                bounds={geometry.collar.interiorBounds}
                state={state}
                yarn={yarn}
                panel="body"
                depth="far"
              />
            )}
          </g>
        ) : null}

        <g transform={geometry.viewTransforms.collar}>
          <g role="button" tabIndex={0} onClick={() => onSelectPart("collar")}>
            {/* Band surface — outer fabric of collar */}
            {geometry.collar.bandSurfacePath && geometry.collar.bandSurfaceBounds ? (
              <FabricFill
                clipId="collar-band-clip"
                bounds={geometry.collar.bandSurfaceBounds}
                state={state}
                yarn={yarn}
                panel={collarFillPanel}
                depth="near"
              />
            ) : (
              <FabricFill
                clipId="collar-clip"
                bounds={geometry.collar.bounds}
                state={state}
                yarn={yarn}
                panel={collarFillPanel}
                depth="near"
              />
            )}
            {state.details.neckTrim &&
            necklineTrim.pattern !== "none" &&
            (state.collarStyle === "crew" || state.collarStyle === "v-neck") ? (
              <TrimFill
                clipId={geometry.collar.bandSurfacePath ? "collar-band-clip" : "collar-clip"}
                bounds={geometry.collar.bandSurfaceBounds ?? geometry.collar.bounds}
                state={state}
                yarn={yarn}
                trim="neckline"
                depth="near"
              />
            ) : null}
            {/* Inner edge — soft darker line where collar joins neckline */}
            {geometry.collar.innerEdgePath ? (
              <path
                d={geometry.collar.innerEdgePath}
                fill="none"
                stroke={rgba(colorToken.deepInk, 0.35)}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {/* Outer silhouette */}
            <path
              d={geometry.collar.path}
              fill={state.collarStyle === "v-neck" ? "none" : "transparent"}
              stroke={edgeStroke}
              strokeWidth={state.collarStyle === "v-neck" ? 5 : 2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <SelectionOverlay path={geometry.collar.path} active={state.activePart === "collar"} />
          </g>
        </g>

        {geometry.details.pockets.map((item, index) => (
          <g key={`pocket-${index}`} transform={geometry.viewTransforms.body} role="button" tabIndex={0} onClick={() => onSelectPart("details")}>
            <g clipPath={`url(#pocket-clip-${index})`}>
              <rect
                x={item.bounds.minX}
                y={item.bounds.minY}
                width={item.bounds.maxX - item.bounds.minX}
                height={item.bounds.maxY - item.bounds.minY}
                fill={state.details.pocketColor}
                opacity={0.92}
              />
              <rect
                x={item.bounds.minX}
                y={item.bounds.minY}
                width={item.bounds.maxX - item.bounds.minX}
                height={item.bounds.maxY - item.bounds.minY}
                fill={`url(#${getTexturePatternId("body")})`}
                opacity={0.26}
              />
              <rect
                x={item.bounds.minX}
                y={item.bounds.minY}
                width={item.bounds.maxX - item.bounds.minX}
                height={item.bounds.maxY - item.bounds.minY}
                fill={`url(#${getDetailPatternId("body", bodyPattern.preset)})`}
                opacity={0.18}
              />
              <rect
                x={item.bounds.minX}
                y={item.bounds.minY}
                width={item.bounds.maxX - item.bounds.minX}
                height={item.bounds.maxY - item.bounds.minY}
                fill="url(#global-key-light)"
                opacity={0.38}
              />
            </g>
            <path d={item.path} fill="none" stroke={mix(edgeStroke, colorToken.white, 0.1)} strokeWidth="1.7" />
            <SelectionOverlay path={item.path} active={state.activePart === "details"} />
          </g>
        ))}

        {state.details.neckTrim && state.collarStyle === "crew" && (
          <path d={geometry.body.necklinePath} fill="none" stroke={rgba(necklineTrim.secondaryColor, 0.46)} strokeWidth="1.1" />
        )}
      </svg>
    </div>
  );
};

type SleeveRenderContext = {
  panelId: "sleeve-left" | "sleeve-right";
  edgeStroke: string;
  softEdgeStroke: string;
  frontOutlineWidth: number;
  contourStrokeWidth: number;
  onSelectPart: (part: SweaterPart) => void;
};

// Рисует один рукав со всеми SVG-плоскостями: нижняя, боковая, торец манжеты,
// внутренняя часть манжеты и фронтальная тканевая поверхность.
const renderSleeve = (
  side: "left" | "right",
  geometry: ReturnType<typeof buildSweaterGeometry>,
  state: SweaterEditorState,
  yarn: YarnProfile,
  ctx: SleeveRenderContext,
) => {
  const sleeve = geometry.sleeves[side];
  const sleevePattern = state.pattern.zones.sleeves;
  const cuffTrim = state.pattern.trims.cuffs;
  const isActive = state.activePart === "sleeves";
  const clipId = `${side}-sleeve-clip`;
  const sideClipId = `${side}-sleeve-side-clip`;
  const endClipId = `${side}-sleeve-end-clip`;
  const underClipId = `${side}-sleeve-under-clip`;
  const interiorClipId = `${side}-sleeve-interior-clip`;
  const isNear = geometry.viewTransforms.nearSleeve === side || geometry.viewTransforms.nearSleeve === "both";
  const transform = side === "left" ? geometry.viewTransforms.leftSleeve : geometry.viewTransforms.rightSleeve;

  // projected-outline clip: same outline as the main front clip, but with the
  // frontTransform matrix applied so it sits in screen-space (projected) coordinates.
  // All 3D depth-planes are rendered outside the <g transform> group (in projected
  // space), so they must be clipped by the projected outline, not the raw one.
  const projectedClipId = `${side}-sleeve-projected-clip`;

  return (
    <g key={side}>
      <defs>
        {sleeve.sidePlanePath ? (
          <clipPath id={sideClipId}>
            <path d={sleeve.sidePlanePath} />
          </clipPath>
        ) : null}
        {sleeve.endPlanePath ? (
          <clipPath id={endClipId}>
            <path d={sleeve.endPlanePath} />
          </clipPath>
        ) : null}
        {sleeve.underPlanePath ? (
          <clipPath id={underClipId}>
            <path d={sleeve.underPlanePath} />
          </clipPath>
        ) : null}
        {sleeve.cuffInteriorPath ? (
          <clipPath id={interiorClipId}>
            <path d={sleeve.cuffInteriorPath} />
          </clipPath>
        ) : null}
        <clipPath id={clipId}>
          <path d={sleeve.outlinePath} />
        </clipPath>
        {/* Projected outline = raw outline + frontTransform. Clips 3D planes to the
            actual screen-space silhouette so FabricFill padding never leaks outside. */}
        {transform ? (
          <clipPath id={projectedClipId}>
            <g transform={transform}>
              <path d={sleeve.outlinePath} />
            </g>
          </clipPath>
        ) : null}
      </defs>
      {/* Wrap all 3D depth planes in the projected-outline guard clip */}
      <g clipPath={transform ? `url(#${projectedClipId})` : undefined}>
      {sleeve.underPlanePath && sleeve.underPlaneBounds ? (
        <g role="button" tabIndex={0} onClick={() => ctx.onSelectPart("sleeves")}>
          <FabricFill
            clipId={underClipId}
            bounds={sleeve.underPlaneBounds}
            state={state}
            yarn={yarn}
            panel={ctx.panelId}
            depth="shadow"
            stripeAxisAngleDeg={sleeve.axisAngleDeg}
          />
          <path d={sleeve.underPlanePath} fill={rgba(sleevePattern.accentColor, 0.03)} stroke="none" />
          <SelectionOverlay path={sleeve.underPlanePath} active={isActive} />
        </g>
      ) : null}
      {sleeve.sidePlanePath && sleeve.sidePlaneBounds ? (
        <g role="button" tabIndex={0} onClick={() => ctx.onSelectPart("sleeves")}>
          <FabricFill
            clipId={sideClipId}
            bounds={sleeve.sidePlaneBounds}
            state={state}
            yarn={yarn}
            panel={ctx.panelId}
            depth={isNear ? "near" : "far"}
            stripeAxisAngleDeg={sleeve.axisAngleDeg}
          />
          <path d={sleeve.sidePlanePath} fill={rgba(sleevePattern.accentColor, isNear ? 0.05 : 0.025)} stroke="none" />
          <SelectionOverlay path={sleeve.sidePlanePath} active={isActive} />
        </g>
      ) : null}
      {sleeve.cuffInteriorPath && sleeve.cuffInteriorBounds ? (
        <g pointerEvents="none" clipPath={`url(#${interiorClipId})`}>
          <rect
            x={sleeve.cuffInteriorBounds.minX - 3}
            y={sleeve.cuffInteriorBounds.minY - 3}
            width={sleeve.cuffInteriorBounds.maxX - sleeve.cuffInteriorBounds.minX + 6}
            height={sleeve.cuffInteriorBounds.maxY - sleeve.cuffInteriorBounds.minY + 6}
            fill={rgba(sleevePattern.primaryColor, 1)}
          />
          <rect
            x={sleeve.cuffInteriorBounds.minX - 3}
            y={sleeve.cuffInteriorBounds.minY - 3}
            width={sleeve.cuffInteriorBounds.maxX - sleeve.cuffInteriorBounds.minX + 6}
            height={sleeve.cuffInteriorBounds.maxY - sleeve.cuffInteriorBounds.minY + 6}
            fill="url(#interior-depth)"
            opacity={0.92}
          />
        </g>
      ) : null}
      {sleeve.endPlanePath && sleeve.endPlaneBounds ? (
        <g role="button" tabIndex={0} onClick={() => ctx.onSelectPart("sleeves")}>
          <FabricFill
            clipId={endClipId}
            bounds={sleeve.endPlaneBounds}
            state={state}
            yarn={yarn}
            panel={ctx.panelId}
            depth="shadow"
            stripeAxisAngleDeg={sleeve.axisAngleDeg}
          />
          <path d={sleeve.endPlanePath} fill={rgba(sleevePattern.secondaryColor, 0.12)} stroke="none" />
          <SelectionOverlay path={sleeve.endPlanePath} active={isActive} />
        </g>
      ) : null}
      </g>{/* end projected-outline guard */}
      <g transform={transform}>
        <g role="button" tabIndex={0} onClick={() => ctx.onSelectPart("sleeves")}>
          <FabricFill
            clipId={clipId}
            bounds={sleeve.bounds}
            state={state}
            yarn={yarn}
            panel={ctx.panelId}
            depth={state.view === "front" ? "neutral" : isNear ? "near" : "far"}
            stripeAxisAngleDeg={sleeve.axisAngleDeg}
          />
          {state.details.cuffs && (
            <g clipPath={`url(#${clipId})`}>
              <path d={sleeve.cuffPath} fill={cuffTrim.primaryColor} />
              <path d={sleeve.cuffPath} fill={`url(#${getTrimTexturePatternId("cuffs")})`} opacity={0.34} />
              <path d={sleeve.cuffPath} fill={`url(#${getTrimDetailPatternId("cuffs", cuffTrim.pattern)})`} opacity={0.34} />
              <path d={sleeve.cuffPath} fill={rgba(cuffTrim.secondaryColor, 0.18)} />
              <path d={sleeve.cuffPath} fill="url(#global-key-light)" opacity={0.5} />
            </g>
          )}
          <path d={sleeve.outlineStrokePath} fill="none" stroke={rgba(colorToken.white, state.view === "front" ? 0.18 : 0.1)} strokeWidth={ctx.frontOutlineWidth} strokeLinejoin="round" />
          <path d={sleeve.outlineStrokePath} fill="none" stroke={state.view === "front" ? ctx.edgeStroke : ctx.softEdgeStroke} strokeWidth={ctx.contourStrokeWidth} strokeLinejoin="round" />
          <SelectionOverlay path={sleeve.outlineStrokePath} active={isActive} />
        </g>
      </g>
    </g>
  );
};
