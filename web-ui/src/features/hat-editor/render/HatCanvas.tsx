// SVG-canvas для редактора шапки.
// Порт паттернов из SweaterCanvas: knit-texture, detail-tile, FabricFill,
// light rig. Шапка — фронтальный вид без 3D-плоскостей.

import { useMemo } from "react";
import { buildHatGeometry, HAT_VIEWPORT } from "../geometry/buildHatGeometry";
import type { HatEditorState } from "../model/types";
import { YARN_PROFILES } from "../../sweater-editor/model/constants";

type HatCanvasProps = {
  state: HatEditorState;
};

// ─── colour helpers ───────────────────────────────────────────────────────────

const hexToRgb = (hex: string) => {
  if (hex.startsWith("rgb")) {
    const v = hex.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
    return { r: v[0] ?? 0, g: v[1] ?? 0, b: v[2] ?? 0 };
  }
  const raw = hex.replace("#", "");
  const n = raw.length === 3
    ? Number.parseInt(raw.split("").map((c) => c + c).join(""), 16)
    : Number.parseInt(raw, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const rgba = (hex: string, a: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

const mix = (base: string, target: string, t: number) => {
  const a = hexToRgb(base);
  const b = hexToRgb(target);
  const bl = (f: number, to: number) => Math.round(f + (to - f) * t);
  return `rgb(${bl(a.r, b.r)},${bl(a.g, b.g)},${bl(a.b, b.b)})`;
};

// ─── knit tile ────────────────────────────────────────────────────────────────

const renderKnitTile = (
  kind: string,
  lightOpacity: number,
  shadowOpacity: number,
  cw: number,
  ch: number,
) => {
  const isRib = kind === "rib-1x1" || kind === "rib-2x2";
  if (isRib) {
    const gap = cw * (kind === "rib-2x2" ? 0.16 : 0.34);
    const col1 = cw * 0.22;
    return (
      <g>
        <path
          d={`M ${(col1).toFixed(1)} 0 L ${(col1).toFixed(1)} ${ch}
              M ${(col1 + gap).toFixed(1)} 0 L ${(col1 + gap).toFixed(1)} ${ch}
              M ${(col1 + cw * 0.34 * 2).toFixed(1)} 0 L ${(col1 + cw * 0.34 * 2).toFixed(1)} ${ch}`}
          stroke={`rgba(255,255,255,${lightOpacity})`}
          strokeWidth={cw * 0.1}
          strokeLinecap="round"
        />
        <path
          d={`M ${(cw * 0.06).toFixed(1)} 0 L ${(cw * 0.06).toFixed(1)} ${ch}
              M ${(cw * 0.06 + cw * 0.34).toFixed(1)} 0 L ${(cw * 0.06 + cw * 0.34).toFixed(1)} ${ch}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cw * 0.07}
        />
      </g>
    );
  }
  if (kind === "seed") {
    const r = cw * 0.17;
    return (
      <g>
        <circle cx={cw * 0.3} cy={ch * 0.3} r={r} fill={`rgba(255,255,255,${lightOpacity})`} />
        <circle cx={cw * 0.7} cy={ch * 0.7} r={r * 0.9} fill={`rgba(255,255,255,${lightOpacity * 0.85})`} />
        <circle cx={cw * 0.25} cy={ch * 0.72} r={r * 0.65} fill={`rgba(0,0,0,${shadowOpacity})`} />
      </g>
    );
  }
  if (kind === "cable") {
    return (
      <g>
        <path
          d={`M ${(cw * 0.2).toFixed(1)} 0 C ${(cw * 0.5).toFixed(1)} ${(ch * 0.35).toFixed(1)} ${(cw * 0.5).toFixed(1)} ${(ch * 0.65).toFixed(1)} ${(cw * 0.2).toFixed(1)} ${ch}
              M ${(cw * 0.8).toFixed(1)} 0 C ${(cw * 0.5).toFixed(1)} ${(ch * 0.35).toFixed(1)} ${(cw * 0.5).toFixed(1)} ${(ch * 0.65).toFixed(1)} ${(cw * 0.8).toFixed(1)} ${ch}`}
          stroke={`rgba(255,255,255,${lightOpacity + 0.06})`}
          strokeWidth={cw * 0.14}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={`M ${(cw * 0.5).toFixed(1)} 0 C ${(cw * 0.35).toFixed(1)} ${(ch * 0.5).toFixed(1)} ${(cw * 0.65).toFixed(1)} ${(ch * 0.5).toFixed(1)} ${(cw * 0.5).toFixed(1)} ${ch}`}
          stroke={`rgba(0,0,0,${shadowOpacity})`}
          strokeWidth={cw * 0.07}
          fill="none"
        />
      </g>
    );
  }
  // stockinette default
  const vB = ch * 0.62;
  return (
    <g>
      <path
        d={`M 0 ${vB.toFixed(1)} L ${(cw * 0.5).toFixed(1)} 0 L ${cw} ${vB.toFixed(1)}
            M 0 ${ch} L ${(cw * 0.5).toFixed(1)} ${(vB * 0.55 + ch * 0.45).toFixed(1)} L ${cw} ${ch}`}
        stroke={`rgba(255,255,255,${lightOpacity})`}
        strokeWidth={cw * 0.09}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={`M 0 ${vB.toFixed(1)} L ${(cw * 0.5).toFixed(1)} 0 L ${cw} ${vB.toFixed(1)}`}
        stroke={`rgba(0,0,0,${shadowOpacity})`}
        strokeWidth={Math.max(0.8, cw * 0.065)}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        transform={`translate(0 ${(ch * 0.12).toFixed(1)})`}
      />
    </g>
  );
};

// ─── HatCanvas ────────────────────────────────────────────────────────────────

export const HatCanvas: React.FC<HatCanvasProps> = ({ state }) => {
  const geometry = useMemo(() => buildHatGeometry(state), [state]);
  const yarn = useMemo(
    () => YARN_PROFILES.find((p) => p.id === state.yarnProfileId) ?? YARN_PROFILES[0],
    [state.yarnProfileId],
  );

  const { width: VW, height: VH } = HAT_VIEWPORT;
  const { pattern } = state;

  // knit tile dimensions
  const knitW = 10 + yarn.textureScale * 0.55;
  const knitH = knitW * 1.26;
  const brimKnitW = knitW * 0.82;
  const brimKnitH = knitH * 0.82;

  const contrast = yarn.contrast;
  const stiffness = yarn.stiffness;
  const strokeOp = 0.18 + contrast * 0.42;
  const lightOp = Math.min(strokeOp + 0.08, 0.6);
  const shadowOp = strokeOp * 0.32;

  // edge colours
  const edgeStroke = mix(pattern.primaryColor, "#432a47", 0.44 + contrast * 0.28);
  const brimEdgeStroke = mix(pattern.brimColor, "#432a47", 0.44 + contrast * 0.28);

  // light rig — same concept as SweaterCanvas, shifted slightly left
  const klX1 = VW * 0.14;
  const klX2 = VW * 0.72;
  const klY1 = VH * 0.05;
  const klY2 = VH * 0.9;

  // brim bounds fallback
  const brimBounds = geometry.brimBounds ?? {
    minX: geometry.bodyBounds.minX,
    maxX: geometry.bodyBounds.maxX,
    minY: geometry.bodyBounds.maxY,
    maxY: geometry.bodyBounds.maxY,
  };

  return (
    <div className="hat-editor__canvas-frame">
      <svg
        className="hat-editor__canvas-svg"
        viewBox={`0 0 ${VW} ${VH}`}
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Редактор модели шапки"
      >
        <defs>
          {/* knit tile — body */}
          <pattern id="hat-body-tile" width={knitW} height={knitH} patternUnits="userSpaceOnUse">
            <rect width={knitW} height={knitH} fill="transparent" />
            {renderKnitTile(pattern.preset, lightOp, shadowOp, knitW, knitH)}
          </pattern>
          {/* knit tile — brim */}
          <pattern id="hat-brim-tile" width={brimKnitW} height={brimKnitH} patternUnits="userSpaceOnUse">
            <rect width={brimKnitW} height={brimKnitH} fill="transparent" />
            {renderKnitTile(pattern.brimPattern, lightOp, shadowOp, brimKnitW, brimKnitH)}
          </pattern>

          {/* light rig */}
          <linearGradient id="hat-key-light" gradientUnits="userSpaceOnUse"
            x1={klX1} y1={klY1} x2={klX2} y2={klY2}>
            <stop offset="0%"  stopColor={rgba("#ffffff", 0.36 + contrast * 0.1)} />
            <stop offset="28%" stopColor={rgba("#ffffff", 0.14 + contrast * 0.05)} />
            <stop offset="55%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor={rgba("#432a47", 0.22 + stiffness * 0.1)} />
          </linearGradient>
          <radialGradient id="hat-ambient" gradientUnits="userSpaceOnUse"
            cx={VW * 0.5} cy={VH * 0.74} r={VW * 0.52}>
            <stop offset="0%"  stopColor={rgba("#432a47", 0.3 + stiffness * 0.08)} />
            <stop offset="50%" stopColor={rgba("#432a47", 0.07)} />
            <stop offset="100%" stopColor="rgba(67,42,71,0)" />
          </radialGradient>
          {stiffness > 0.14 && (
            <linearGradient id="hat-sheen" gradientUnits="userSpaceOnUse"
              x1={VW / 2 - VW * 0.2} y1={VH * 0.15} x2={VW / 2 + VW * 0.25} y2={VH * 0.85}>
              <stop offset="40%" stopColor="rgba(255,255,255,0)" />
              <stop offset="50%" stopColor={rgba("#ffffff", 0.08 + (1 - yarn.fuzz) * 0.16)} />
              <stop offset="55%" stopColor={rgba("#ffffff", 0.14 + (1 - yarn.fuzz) * 0.22)} />
              <stop offset="60%" stopColor={rgba("#ffffff", 0.08 + (1 - yarn.fuzz) * 0.16)} />
              <stop offset="70%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          )}

          {/* clip paths */}
          <clipPath id="hat-crown-clip">
            <path d={geometry.crownPath + ` L ${HAT_VIEWPORT.centerX + geometry.halfWidthPx} ${geometry.bodyBounds.minY} L ${HAT_VIEWPORT.centerX - geometry.halfWidthPx} ${geometry.bodyBounds.minY} Z`} />
          </clipPath>
          <clipPath id="hat-body-clip">
            <path d={geometry.bodyPath} />
          </clipPath>
          {geometry.brimPath ? (
            <clipPath id="hat-brim-clip">
              <path d={geometry.brimPath} />
            </clipPath>
          ) : null}
          <clipPath id="hat-outline-clip">
            <path d={geometry.outlinePath} />
          </clipPath>
        </defs>

        {/* ── crown zone ── */}
        <g clipPath="url(#hat-outline-clip)">
          {/* base colour — covers entire outline so crown dome has no gap */}
          <path d={geometry.outlinePath} fill={pattern.primaryColor} />

          {/* stripe / color-block on crown */}
          {pattern.colorMode === "stripes" && state.brimStyle !== "none" &&
            Array.from({ length: Math.max(2, pattern.stripeCount) }).map((_, i) => {
              const totalH = geometry.brimBottomY - geometry.topY;
              const stripeH = totalH / Math.max(2, pattern.stripeCount);
              if (pattern.stripeDirection !== "horizontal") return null;
              return (
                <rect
                  key={`h-stripe-${i}`}
                  x={geometry.bodyBounds.minX - 10}
                  y={geometry.topY + i * stripeH}
                  width={geometry.bodyBounds.maxX - geometry.bodyBounds.minX + 20}
                  height={stripeH * (pattern.stripeWidth / 100)}
                  fill={i % 2 === 0 ? pattern.secondaryColor : "transparent"}
                  opacity={i % 2 === 0 ? 0.9 : 0}
                />
              );
            })
          }
          {pattern.colorMode === "stripes" && pattern.stripeDirection === "vertical" &&
            Array.from({ length: Math.max(2, pattern.stripeCount) }).map((_, i) => {
              const totalW = geometry.halfWidthPx * 2;
              const stripeW = totalW / Math.max(2, pattern.stripeCount);
              return (
                <rect
                  key={`v-stripe-${i}`}
                  x={geometry.bodyBounds.minX + i * stripeW}
                  y={geometry.topY - 20}
                  width={stripeW * (pattern.stripeWidth / 100)}
                  height={geometry.brimBottomY - geometry.topY + 30}
                  fill={i % 2 === 0 ? pattern.secondaryColor : "transparent"}
                  opacity={i % 2 === 0 ? 0.9 : 0}
                />
              );
            })
          }
          {pattern.colorMode === "color-block" && (
            <>
              <rect
                x={geometry.bodyBounds.minX - 10}
                y={geometry.topY - 20}
                width={geometry.halfWidthPx * 2 + 20}
                height={(geometry.bodyBounds.maxY - geometry.topY) * 0.36}
                fill={pattern.secondaryColor}
                opacity={0.96}
              />
              <rect
                x={geometry.bodyBounds.minX - 10}
                y={geometry.topY - 20 + (geometry.bodyBounds.maxY - geometry.topY) * 0.36}
                width={geometry.halfWidthPx * 2 + 20}
                height={(geometry.bodyBounds.maxY - geometry.topY) * 0.1}
                fill={pattern.accentColor}
                opacity={0.22}
              />
            </>
          )}

          {/* knit texture overlay — body */}
          <path d={geometry.outlinePath} fill="url(#hat-body-tile)" opacity={0.22 + contrast * 0.1} />

          {/* light */}
          <path d={geometry.outlinePath} fill="url(#hat-key-light)" opacity={0.68} />
          <path d={geometry.outlinePath} fill="url(#hat-ambient)" opacity={0.32} />
          {stiffness > 0.14 && (
            <path d={geometry.outlinePath} fill="url(#hat-sheen)" opacity={0.46 * (0.4 + stiffness * 0.6)} />
          )}
        </g>

        {/* ── brim zone (overpaints bottom of outline) ── */}
        {geometry.brimPath ? (
          <g clipPath="url(#hat-brim-clip)">
            {/* brim base colour */}
            <rect
              x={brimBounds.minX - 2} y={brimBounds.minY}
              width={brimBounds.maxX - brimBounds.minX + 4}
              height={brimBounds.maxY - brimBounds.minY}
              fill={pattern.brimColor}
            />
            {/* brim knit tile */}
            <rect
              x={brimBounds.minX - 2} y={brimBounds.minY}
              width={brimBounds.maxX - brimBounds.minX + 4}
              height={brimBounds.maxY - brimBounds.minY}
              fill="url(#hat-brim-tile)"
              opacity={0.26 + contrast * 0.1}
            />
            {/* subtle secondary tint */}
            <rect
              x={brimBounds.minX - 2} y={brimBounds.minY}
              width={brimBounds.maxX - brimBounds.minX + 4}
              height={brimBounds.maxY - brimBounds.minY}
              fill={rgba(pattern.brimSecondaryColor, 0.14)}
            />
            {/* brim lighting */}
            <rect
              x={brimBounds.minX - 2} y={brimBounds.minY}
              width={brimBounds.maxX - brimBounds.minX + 4}
              height={brimBounds.maxY - brimBounds.minY}
              fill="url(#hat-key-light)"
              opacity={0.55}
            />
            <rect
              x={brimBounds.minX - 2} y={brimBounds.minY}
              width={brimBounds.maxX - brimBounds.minX + 4}
              height={brimBounds.maxY - brimBounds.minY}
              fill="url(#hat-ambient)"
              opacity={0.28}
            />
            {/* brim border stroke */}
            <path
              d={geometry.brimPath}
              fill="none"
              stroke={rgba("#ffffff", 0.16)}
              strokeWidth={8}
              strokeLinejoin="round"
            />
            <path
              d={geometry.brimPath}
              fill="none"
              stroke={brimEdgeStroke}
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
          </g>
        ) : null}

        {/* ── fold crease line ── */}
        {geometry.foldLinePath ? (
          <path
            d={geometry.foldLinePath}
            fill="none"
            stroke={rgba(pattern.brimColor, 0.55)}
            strokeWidth={1.4}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
        ) : null}

        {/* ── outer silhouette stroke ── */}
        <path
          d={geometry.outlinePath}
          fill="none"
          stroke={rgba("#ffffff", 0.18)}
          strokeWidth={10}
          strokeLinejoin="round"
        />
        <path
          d={geometry.outlinePath}
          fill="none"
          stroke={edgeStroke}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
