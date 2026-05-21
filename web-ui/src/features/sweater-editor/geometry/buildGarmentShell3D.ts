import { YARN_PROFILES } from "../model/constants";
import { PX_PER_CM, SWEATER_VIEWPORT, buildSweaterGeometry } from "./buildSweaterGeometry";
import type {
  GarmentCamera,
  GarmentRenderModel,
  MaterialKey,
  RenderSurface,
  SweaterEditorState,
  SweaterView,
} from "../model/types";

// WebGL geometry engine. Архитектура:
//   • buildBodyTube     — бесшовный эллиптический тюб, который плавно закрывается
//                         в "shoulder dome" и заканчивается у горловины. Не нужен
//                         отдельный cap — дыры нет.
//   • buildTaperedTube  — рукава и манжеты
//   • buildCollarBand   — воротник

/** 1 cm → Three.js world units */
const CM = 0.08;
type Vec3 = [number, number, number];
const radiusFromCircumference = (circumferenceCm: number) => (circumferenceCm * CM) / (Math.PI * 2);

// ── resolution ────────────────────────────────────────────────────────────────
const N_SIDES      = 96;
const N_SEGS       = 88;
const N_CUFF_SEGS  = 12;
const N_BODY_ANG   = 168;
const N_BODY_H     = 180;  // dense rings keep the shoulder dome rounded.
const N_COLLAR_ANG = 96;
const N_COLLAR_SEGS=  10;
const N_SHOULDER_ARC = 48;
const N_SHOULDER_BLEND = 36;
const N_NECK_CURVE = 72;
const N_NECK_BAND = 8;

// ── math helpers ──────────────────────────────────────────────────────────────

function cross3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm3(v: [number, number, number]): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(e0: number, e1: number, v: number): number {
  const t = clamp01((v - e0) / Math.max(e1 - e0, 1e-6));
  return t * t * (3 - 2 * t);
}

function dist2(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function blend3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ];
}

function addScaled3(a: Vec3, b: Vec3, scaleValue: number): Vec3 {
  return [
    a[0] + b[0] * scaleValue,
    a[1] + b[1] * scaleValue,
    a[2] + b[2] * scaleValue,
  ];
}

function tubeFrame(direction: Vec3): { d: Vec3; right: Vec3; up: Vec3 } {
  const d = norm3(direction);
  const worldRef: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const right = norm3(cross3(worldRef, d));
  const up = norm3(cross3(d, right));

  return { d, right, up };
}

function sleeveSectionScales(t: number, isMain: boolean): { sideScale: number; upScale: number } {
  if (!isMain) {
    return { sideScale: 1, upScale: 1 };
  }

  const blend = smoothstep(0, 0.58, t);

  return {
    sideScale: lerp(0.72, 0.82, blend),
    upScale: lerp(1.14, 1.02, blend),
  };
}

function sleeveCenterPoint(
  attachPt: Vec3,
  d: Vec3,
  length: number,
  t: number,
  isMain: boolean,
): Vec3 {
  const sBlend = isMain ? smoothstep(0, 0.14, t) : 1;
  const drop = isMain ? Math.sin(Math.PI * clamp01(t)) * length * 0.004 : 0;
  const yProg = isMain ? t * lerp(0.9, 1, sBlend) : t;
  const zProg = isMain ? t * lerp(0.94, 1, sBlend) : t;

  return [
    attachPt[0] + d[0] * t * length,
    attachPt[1] + d[1] * yProg * length - drop,
    attachPt[2] + d[2] * zProg * length,
  ];
}

function bodyTopRelief(
  height: number,
  t: number,
  angle: number,
  neckCutDepth: number,
  shoulderDrop: number,
): number {
  const topInfluence = smoothstep(0.82, 1.0, t);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const frontness = Math.max(0, cosA);
  const sidiness = Math.abs(sinA);
  const frontNeckDip = neckCutDepth * topInfluence * Math.pow(frontness, 2.35);
  const sideShoulderDrop = shoulderDrop * topInfluence * Math.pow(sidiness, 1.5);

  return Math.min(height * 0.22, frontNeckDip + sideShoulderDrop);
}

function bodySurfacePoint(
  height: number,
  widthFn: (t: number) => number,
  depthFn: (t: number) => number,
  t: number,
  angle: number,
  neckCutDepth: number,
  shoulderDrop: number,
): Vec3 {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const topRelief = bodyTopRelief(height, t, angle, neckCutDepth, shoulderDrop);

  return [
    widthFn(t) * sinA,
    t * height - topRelief,
    depthFn(t) * cosA,
  ];
}

function bodySurfaceNormal(
  widthFn: (t: number) => number,
  depthFn: (t: number) => number,
  t: number,
  angle: number,
): Vec3 {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const nx = sinA / Math.max(widthFn(t), 0.001);
  const nz = cosA / Math.max(depthFn(t), 0.001);

  return norm3([nx, 0, nz]);
}

// ── camera ────────────────────────────────────────────────────────────────────
// totalHalfWidth — полная горизонтальная полуширина с рукавами (world units)

function buildCamera(
  view: SweaterView,
  garmentLength: number,
  totalHalfWidth: number,
): GarmentCamera {
  const h  = garmentLength * CM;
  const cy = h * 0.45;

  // FOV=46°. Показываем ~78% вылета рукавов: тело крупное, рукава чуть обрезаются по краям
  const fovHalf = 23 * (Math.PI / 180);
  const distW   = totalHalfWidth * 0.78 / Math.tan(fovHalf) * 1.08;
  const distH   = h              * 0.55 / Math.tan(fovHalf);
  const dist    = Math.max(distW, distH);

  switch (view) {
    case "front":
      return { position: [0, cy, dist], target: [0, cy * 0.80, 0], fovDeg: 46 };
    case "three-quarter-left":
      return { position: [-totalHalfWidth * 0.28, cy, dist * 0.88],
               target:   [0, cy * 0.80, 0], fovDeg: 46 };
    case "three-quarter-right":
      return { position: [ totalHalfWidth * 0.28, cy, dist * 0.88],
               target:   [0, cy * 0.80, 0], fovDeg: 46 };
  }
}

// ── body tube c shoulder dome ─────────────────────────────────────────────────
//
// Единый бесшовный тюб. Вместо отдельного "shoulder cap" (который выглядел
// как плоская полка), тюб сам плавно сужается от ширины плеча до горловины
// в верхней части ("купол плеча"). Результат: нет видимой дыры сверху,
// нет отдельных панелей, нет стыков.
//
// widthFn(t) и depthFn(t) уже включают dome-переход.

function buildBodyTube(
  id: string,
  materialKey: MaterialKey,
  layer: number,
  height: number,
  widthFn: (t: number) => number,
  depthFn: (t: number) => number,
  neckCutDepth: number,
  shoulderDrop: number,
  neckSideY: number,
  neckHalfAngle: number,
  nAngles: number,
  nHeights: number,
): RenderSurface {
  const cols   = nAngles + 1;
  const rows   = nHeights + 1;
  const vCount = cols * rows;
  const vertices = new Float32Array(vCount * 3);
  const uvs      = new Float32Array(vCount * 2);
  const normals  = new Float32Array(vCount * 3);
  const indices: number[] = [];

  const isInsideNeckOpening = (t: number, angle: number): boolean => {
    const frontDistance = Math.acos(clamp(Math.cos(angle), -1, 1));
    if (frontDistance > neckHalfAngle) return false;

    const local = frontDistance / Math.max(neckHalfAngle, 1e-6);
    const cup = 1 - local * local;
    const necklineY = neckSideY - neckCutDepth * cup;
    return t * height >= necklineY;
  };

  for (let j = 0; j < rows; j++) {
    const t  = j / nHeights;
    const hw = widthFn(t);
    const hd = depthFn(t);

    for (let i = 0; i < cols; i++) {
      const u     = i / nAngles;
      const angle = u * Math.PI * 2;
      const cosA  = Math.cos(angle);
      const sinA  = Math.sin(angle);

      // Эллипс: u=0 → передний центр (z=+hd), u=0.25 → правый бок (x=+hw)
      const x = hw * sinA;
      const z = hd * cosA;

      // Нормаль к эллипсу в плоскости XZ
      const nx_raw = sinA / Math.max(hw, 0.001);
      const nz_raw = cosA / Math.max(hd, 0.001);
      const nLen   = Math.hypot(nx_raw, nz_raw) || 1;

      const y = t * height - bodyTopRelief(height, t, angle, neckCutDepth, shoulderDrop);

      const vi = j * cols + i;
      vertices[vi * 3    ] = x;
      vertices[vi * 3 + 1] = y;
      vertices[vi * 3 + 2] = z;
      uvs[vi * 2    ] = u;
      uvs[vi * 2 + 1] = t;
      normals[vi * 3    ] = nx_raw / nLen;
      normals[vi * 3 + 1] = 0;
      normals[vi * 3 + 2] = nz_raw / nLen;
    }
  }

  for (let j = 0; j < nHeights; j++) {
    for (let i = 0; i < nAngles; i++) {
      const a = j       * cols + i;
      const b = j       * cols + (i + 1);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + (i + 1);
      const uMid = (i + 0.5) / nAngles;
      const tMid = (j + 0.5) / nHeights;
      const angleMid = uMid * Math.PI * 2;
      if (isInsideNeckOpening(tMid, angleMid)) continue;

      indices.push(a, b, d, a, d, c);
    }
  }

  return { id, materialKey, layer, vertices, indices: new Uint32Array(indices), uvs, normals };
}

// ── tapered tube (рукав / манжета) ───────────────────────────────────────────

function buildTaperedTube(
  id: string,
  materialKey: MaterialKey,
  layer: number,
  attachPt: Vec3,
  direction: Vec3,
  radiusFn: (t: number) => number,
  length: number,
  nSides: number,
  nSegs: number,
): RenderSurface {
  const frame = tubeFrame(direction);
  const d = frame.d;
  const isMain = id.startsWith("sleeve");
  const right = frame.right;
  const up = frame.up;

  const vCount = (nSegs + 1) * nSides;
  const vertices = new Float32Array(vCount * 3);
  const uvs      = new Float32Array(vCount * 2);
  const normals  = new Float32Array(vCount * 3);
  const indices  = new Uint32Array(nSegs * nSides * 6);

  for (let j = 0; j <= nSegs; j++) {
    const t  = j / nSegs;
    const r  = radiusFn(t);    // полный радиус без сужения у основания

    // Плавный выход из плеча: первые 22% рукава идут горизонтальнее
    const rootBlend = isMain ? 1 - smoothstep(0, 0.2, t) : 0;
    const center = sleeveCenterPoint(attachPt, d, length, t, isMain);
    const socketSink = rootBlend * r * 0.32;
    const cx = center[0] - d[0] * socketSink;
    const cy = center[1] + d[1] * socketSink * 0.16;
    const cz = center[2] - d[2] * socketSink;
    const { sideScale, upScale } = sleeveSectionScales(t, isMain);

    for (let i = 0; i < nSides; i++) {
      const angle = (i / nSides) * Math.PI * 2;
      const cos   = Math.cos(angle);
      const sin   = Math.sin(angle);
      const normal = norm3([
        right[0] * (cos / sideScale) + up[0] * (sin / upScale),
        right[1] * (cos / sideScale) + up[1] * (sin / upScale),
        right[2] * (cos / sideScale) + up[2] * (sin / upScale),
      ]);
      const vi    = j * nSides + i;
      vertices[vi * 3    ] = cx + right[0] * cos * r * sideScale + up[0] * sin * r * upScale;
      vertices[vi * 3 + 1] = cy + right[1] * cos * r * sideScale + up[1] * sin * r * upScale;
      vertices[vi * 3 + 2] = cz + right[2] * cos * r * sideScale + up[2] * sin * r * upScale;
      uvs[vi * 2    ] = i / nSides;
      uvs[vi * 2 + 1] = t;
      normals[vi * 3    ] = normal[0];
      normals[vi * 3 + 1] = normal[1];
      normals[vi * 3 + 2] = normal[2];
    }
  }

  let fi = 0;
  for (let j = 0; j < nSegs; j++) {
    for (let i = 0; i < nSides; i++) {
      const next = (i + 1) % nSides;
      const a  = j       * nSides + i;
      const b  = j       * nSides + next;
      const c  = (j + 1) * nSides + i;
      const dv = (j + 1) * nSides + next;
      indices[fi++] = a; indices[fi++] = b; indices[fi++] = dv;
      indices[fi++] = a; indices[fi++] = dv; indices[fi++] = c;
    }
  }

  return { id, materialKey, layer, vertices, indices, uvs, normals };
}

// ── collar band ───────────────────────────────────────────────────────────────

function buildShoulderBlendSurface(
  id: string,
  materialKey: MaterialKey,
  layer: number,
  sideSign: -1 | 1,
  height: number,
  bodyWidthFn: (t: number) => number,
  bodyDepthFn: (t: number) => number,
  neckCutDepth: number,
  shoulderDrop: number,
  attachT: number,
  attachPt: Vec3,
  direction: Vec3,
  radiusFn: (t: number) => number,
  length: number,
  nArc: number,
  nBlend: number,
): RenderSurface {
  const frame = tubeFrame(direction);
  const cols = nArc + 1;
  const rows = nBlend + 1;
  const vCount = cols * rows;
  const vertices = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const normals = new Float32Array(vCount * 3);
  const indices = new Uint32Array(nArc * nBlend * 6);
  const arc = Math.PI * 0.34;
  const sleeveBlendT = 0.11;
  const rootRadius = radiusFn(0);

  for (let j = 0; j < rows; j += 1) {
    const v = j / nBlend;
    const blend = smoothstep(0, 1, v);
    const sleeveT = blend * sleeveBlendT;
    const r = radiusFn(sleeveT);
    const rootBlend = 1 - smoothstep(0, 0.2, sleeveT);
    const center = sleeveCenterPoint(attachPt, frame.d, length, sleeveT, true);
    const socketSink = rootBlend * r * 0.32;
    const { sideScale, upScale } = sleeveSectionScales(sleeveT, true);
    const sleeveCenter: Vec3 = [
      center[0] - frame.d[0] * socketSink,
      center[1] + frame.d[1] * socketSink * 0.16,
      center[2] - frame.d[2] * socketSink,
    ];

    for (let i = 0; i < cols; i += 1) {
      const u = i / nArc;
      const local = (u - 0.5) * arc;
      const bodyAngle = sideSign * Math.PI / 2 + local * sideSign;
      const crown = Math.max(0, Math.cos(local));
      const bodyT = clamp01(attachT - 0.035 + crown * 0.02);
      const bodyPoint = bodySurfacePoint(
        height,
        bodyWidthFn,
        bodyDepthFn,
        bodyT,
        bodyAngle,
        neckCutDepth,
        shoulderDrop,
      );
      const bodyNormal = bodySurfaceNormal(bodyWidthFn, bodyDepthFn, bodyT, bodyAngle);
      const sleeveAngle = Math.PI / 2 - sideSign * local;
      const cos = Math.cos(sleeveAngle);
      const sin = Math.sin(sleeveAngle);
      const sleeveNormal = norm3([
        frame.right[0] * (cos / sideScale) + frame.up[0] * (sin / upScale),
        frame.right[1] * (cos / sideScale) + frame.up[1] * (sin / upScale),
        frame.right[2] * (cos / sideScale) + frame.up[2] * (sin / upScale),
      ]);
      const sleevePoint: Vec3 = [
        sleeveCenter[0] + frame.right[0] * cos * r * sideScale + frame.up[0] * sin * r * upScale,
        sleeveCenter[1] + frame.right[1] * cos * r * sideScale + frame.up[1] * sin * r * upScale,
        sleeveCenter[2] + frame.right[2] * cos * r * sideScale + frame.up[2] * sin * r * upScale,
      ];
      const normal = norm3(blend3(bodyNormal, sleeveNormal, blend));
      const raised = addScaled3(
        blend3(bodyPoint, sleevePoint, blend),
        normal,
        rootRadius * (0.008 + Math.sin(Math.PI * blend) * 0.012),
      );
      const vi = j * cols + i;

      vertices[vi * 3] = raised[0];
      vertices[vi * 3 + 1] = raised[1];
      vertices[vi * 3 + 2] = raised[2];
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = 0.1 + blend * 0.14;
      normals[vi * 3] = normal[0];
      normals[vi * 3 + 1] = normal[1];
      normals[vi * 3 + 2] = normal[2];
    }
  }

  let fi = 0;
  for (let j = 0; j < nBlend; j += 1) {
    for (let i = 0; i < nArc; i += 1) {
      const a = j * cols + i;
      const b = j * cols + (i + 1);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + (i + 1);
      indices[fi++] = a; indices[fi++] = b; indices[fi++] = d;
      indices[fi++] = a; indices[fi++] = d; indices[fi++] = c;
    }
  }

  return { id, materialKey, layer, vertices, indices, uvs, normals };
}

// ── collar band ───────────────────────────────────────────────────────────────

function buildCollarBand(
  id: string,
  materialKey: MaterialKey,
  layer: number,
  neckRA: number,
  neckRB: number,
  collarHeight: number,
  bottomY: number,
  nSides: number,
  nSegs: number,
): RenderSurface {
  const cols   = nSides + 1;
  const rows   = nSegs  + 1;
  const vCount = cols * rows;
  const vertices = new Float32Array(vCount * 3);
  const uvs      = new Float32Array(vCount * 2);
  const normals  = new Float32Array(vCount * 3);
  const indices  = new Uint32Array(nSides * nSegs * 6);

  for (let j = 0; j < rows; j++) {
    const t     = j / nSegs;
    const y     = bottomY + t * collarHeight;
    // Небольшой расклёш кверху — типично для трикотажного воротника
    const flare = 1 + t * 0.04;
    const ra    = neckRA * flare;
    const rb    = neckRB * flare;

    for (let i = 0; i < cols; i++) {
      const u     = i / nSides;
      const angle = u * Math.PI * 2;
      const cosA  = Math.cos(angle);
      const sinA  = Math.sin(angle);

      const nx_raw = sinA / Math.max(ra, 0.001);
      const nz_raw = cosA / Math.max(rb, 0.001);
      const nLen   = Math.hypot(nx_raw, nz_raw) || 1;

      const vi = j * cols + i;
      vertices[vi * 3    ] = ra * sinA;
      vertices[vi * 3 + 1] = y;
      vertices[vi * 3 + 2] = rb * cosA;
      uvs[vi * 2    ] = u;
      uvs[vi * 2 + 1] = t;
      normals[vi * 3    ] = nx_raw / nLen;
      normals[vi * 3 + 1] = 0;
      normals[vi * 3 + 2] = nz_raw / nLen;
    }
  }

  let fi = 0;
  for (let j = 0; j < nSegs; j++) {
    for (let i = 0; i < nSides; i++) {
      const a  = j       * cols + i;
      const b  = j       * cols + (i + 1);
      const c  = (j + 1) * cols + i;
      const dv = (j + 1) * cols + (i + 1);
      indices[fi++] = a; indices[fi++] = c; indices[fi++] = dv;
      indices[fi++] = a; indices[fi++] = dv; indices[fi++] = b;
    }
  }

  return { id, materialKey, layer, vertices, indices, uvs, normals };
}

// ── main entry point ──────────────────────────────────────────────────────────

function buildNeckInteriorSurface(
  id: string,
  layer: number,
  neckHalfWidth: number,
  neckDepth: number,
  sideY: number,
  frontZ: number,
  backZ: number,
  nCurve: number,
  nDepth: number,
): RenderSurface {
  const cols = nCurve + 1;
  const rows = nDepth + 1;
  const vCount = cols * rows;
  const vertices = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const normals = new Float32Array(vCount * 3);
  const indices = new Uint32Array(nCurve * nDepth * 6);

  for (let j = 0; j < rows; j += 1) {
    const v = j / nDepth;
    const vb = smoothstep(0, 1, v);

    for (let i = 0; i < cols; i += 1) {
      const u = i / nCurve;
      const s = u * 2 - 1;
      const cup = 1 - s * s;
      const frontX = s * neckHalfWidth;
      const frontY = sideY - neckDepth * cup;
      const backX = s * neckHalfWidth * (0.76 + cup * 0.04);
      const backY = sideY + neckDepth * (0.05 + cup * 0.03);
      const vi = j * cols + i;

      vertices[vi * 3] = lerp(frontX, backX, vb);
      vertices[vi * 3 + 1] = lerp(frontY, backY, vb) - Math.sin(Math.PI * vb) * neckDepth * 0.04;
      vertices[vi * 3 + 2] = lerp(frontZ, -backZ, vb);
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = v;
      normals[vi * 3] = 0;
      normals[vi * 3 + 1] = -0.2;
      normals[vi * 3 + 2] = 1;
    }
  }

  let fi = 0;
  for (let j = 0; j < nDepth; j += 1) {
    for (let i = 0; i < nCurve; i += 1) {
      const a = j * cols + i;
      const b = j * cols + (i + 1);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + (i + 1);
      indices[fi++] = a; indices[fi++] = c; indices[fi++] = d;
      indices[fi++] = a; indices[fi++] = d; indices[fi++] = b;
    }
  }

  return { id, materialKey: "collar-interior", layer, vertices, indices, uvs, normals };
}

function buildCrewNeckTrimSurface(
  id: string,
  layer: number,
  neckHalfWidth: number,
  neckDepth: number,
  sideY: number,
  frontZ: number,
  bandWidth: number,
  nCurve: number,
  nBand: number,
): RenderSurface {
  const cols = nCurve + 1;
  const rows = nBand + 1;
  const vCount = cols * rows;
  const vertices = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const normals = new Float32Array(vCount * 3);
  const indices = new Uint32Array(nCurve * nBand * 6);

  for (let j = 0; j < rows; j += 1) {
    const v = j / nBand;
    const vb = smoothstep(0, 1, v);

    for (let i = 0; i < cols; i += 1) {
      const u = i / nCurve;
      const s = u * 2 - 1;
      const side = Math.abs(s);
      const cup = 1 - s * s;
      const innerX = s * neckHalfWidth;
      const innerY = sideY - neckDepth * cup;
      const outerX = innerX + s * bandWidth * (0.36 + side * 0.28);
      const outerY = innerY - bandWidth * (0.72 + cup * 0.26);
      const vi = j * cols + i;

      vertices[vi * 3] = lerp(innerX, outerX, vb);
      vertices[vi * 3 + 1] = lerp(innerY, outerY, vb);
      vertices[vi * 3 + 2] = frontZ + bandWidth * (0.16 - vb * 0.08);
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = v;
      normals[vi * 3] = 0;
      normals[vi * 3 + 1] = 0.08;
      normals[vi * 3 + 2] = 1;
    }
  }

  let fi = 0;
  for (let j = 0; j < nBand; j += 1) {
    for (let i = 0; i < nCurve; i += 1) {
      const a = j * cols + i;
      const b = j * cols + (i + 1);
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + (i + 1);
      indices[fi++] = a; indices[fi++] = c; indices[fi++] = d;
      indices[fi++] = a; indices[fi++] = d; indices[fi++] = b;
    }
  }

  return { id, materialKey: "collar", layer, vertices, indices, uvs, normals };
}

export function buildGarmentShell3D(state: SweaterEditorState): GarmentRenderModel {
  const m    = state.derived.measurements;
  const yarn = YARN_PROFILES.find((p) => p.id === state.yarnProfileId) ?? YARN_PROFILES[0];
  const canonical = buildSweaterGeometry(state, "front");

  const height     = m.garmentLength   * CM;
  const pxToWorld = CM / PX_PER_CM;
  const bodyBottomPx = SWEATER_VIEWPORT.bodyTopY + m.garmentLength * PX_PER_CM;
  const toWorldX = (x: number) => (x - SWEATER_VIEWPORT.centerX) * pxToWorld;
  const toWorldY = (y: number) => (bodyBottomPx - y) * pxToWorld;
  const toWorldPoint = (x: number, y: number): Vec3 => [toWorldX(x), toWorldY(y), 0];
  const leftArmhole = canonical.connectors.leftArmholeSegment;
  const rightArmhole = canonical.connectors.rightArmholeSegment;
  const leftArmholeStart = toWorldPoint(leftArmhole.start.x, leftArmhole.start.y);
  const leftArmholeEnd = toWorldPoint(leftArmhole.end.x, leftArmhole.end.y);
  const rightArmholeStart = toWorldPoint(rightArmhole.start.x, rightArmhole.start.y);
  const rightArmholeEnd = toWorldPoint(rightArmhole.end.x, rightArmhole.end.y);
  const leftArmholeMid: Vec3 = [
    (leftArmholeStart[0] + leftArmholeEnd[0]) / 2,
    (leftArmholeStart[1] + leftArmholeEnd[1]) / 2,
    0,
  ];
  const rightArmholeMid: Vec3 = [
    (rightArmholeStart[0] + rightArmholeEnd[0]) / 2,
    (rightArmholeStart[1] + rightArmholeEnd[1]) / 2,
    0,
  ];
  const hemHW = Math.abs(toWorldX(canonical.connectors.hemSegment.end.x));
  const underarmHW = Math.max(Math.abs(leftArmholeEnd[0]), Math.abs(rightArmholeEnd[0]));
  const shoulderHW = Math.max(Math.abs(leftArmholeStart[0]), Math.abs(rightArmholeStart[0]));
  const waistHW =
    Math.max(hemHW, underarmHW) +
    (state.silhouette === "fitted" ? -2.65 * CM : state.silhouette === "oversized" ? 1.76 * CM : 0);
  const tWaist = 0.4;
  const tUnderarm = clamp01(((leftArmholeEnd[1] + rightArmholeEnd[1]) / 2) / Math.max(height, 1e-6));
  const tShoulder = clamp01(((leftArmholeStart[1] + rightArmholeStart[1]) / 2) / Math.max(height, 1e-6));
  const tNeck = clamp01(toWorldY(canonical.connectors.necklineSegment.start.y) / Math.max(height, 1e-6));
  const halfDepth  = (8.5 + yarn.thickness * 11) * CM;

  // Горловина
  const neckRA = Math.max((m.necklineWidth / 2) * CM * 0.84, Math.abs(toWorldX(canonical.connectors.necklineSegment.start.x)) * 0.92);
  const neckRB = halfDepth * 0.58;
  const neckCutDepth = Math.min(Math.max(m.necklineDepth * CM * 0.62, height * 0.075), height * 0.16);
  const shoulderDrop = Math.min(
    Math.max((tShoulder - tUnderarm) * height * 0.12, 0.8 * CM),
    2.1 * CM,
  );
  const shoulderTopHW = Math.max(neckRA * 1.38, shoulderHW * 0.74);
  const shoulderTopDepth = Math.max(neckRB * 1.12, halfDepth * 0.8);
  const neckHalfAngle = clamp(Math.asin(clamp(neckRA / Math.max(shoulderTopHW, 1e-6), 0.18, 0.86)), 0.32, 0.74);
  const neckSideY = tNeck * height;
  const neckFrontZ = shoulderTopDepth * 1.03;
  const neckBackZ = neckRB * 0.58;
  const crewTrimWidth = Math.max(m.collarHeight * CM * 0.24, 0.1);

  // Уровень проймы
  // widthFn: hem → bust → (плавное сужение) → dome → neckRA
  function bodyWidthFn(t: number): number {
    if (t <= tWaist) {
      return lerp(hemHW, waistHW, smoothstep(0, tWaist, t));
    }
    if (t <= tUnderarm) {
      return lerp(waistHW, underarmHW, smoothstep(tWaist, tUnderarm, t));
    }
    if (t <= tShoulder) {
      return lerp(underarmHW, shoulderHW, smoothstep(tUnderarm, tShoulder, t));
    }
    return lerp(shoulderHW, shoulderTopHW, smoothstep(tShoulder, 1.0, t));
  }

  // depthFn: halfDepth → (dome) → neckRB
  function bodyDepthFn(t: number): number {
    if (t <= tShoulder) return halfDepth;
    const ct = smoothstep(tShoulder, 1.0, t);
    return lerp(halfDepth, shoulderTopDepth, ct);
  }

  // ── Рукава ────────────────────────────────────────────────────────────────
  const leftCuff = canonical.connectors.leftCuffSegment;
  const rightCuff = canonical.connectors.rightCuffSegment;
  const leftCuffMid = toWorldPoint((leftCuff.start.x + leftCuff.end.x) / 2, (leftCuff.start.y + leftCuff.end.y) / 2);
  const rightCuffMid = toWorldPoint((rightCuff.start.x + rightCuff.end.x) / 2, (rightCuff.start.y + rightCuff.end.y) / 2);
  const canonicalSleeveLen =
    (dist2([leftCuffMid[0], leftCuffMid[1]], [leftArmholeMid[0], leftArmholeMid[1]]) +
      dist2([rightCuffMid[0], rightCuffMid[1]], [rightArmholeMid[0], rightArmholeMid[1]])) /
    2;
  const sleeveLen = canonicalSleeveLen > 0 ? canonicalSleeveLen : m.sleeveLength * CM;
  const leftDir = norm3([
    leftCuffMid[0] - leftArmholeMid[0],
    leftCuffMid[1] - leftArmholeMid[1],
    0.014,
  ]);
  const rightDir = norm3([
    rightCuffMid[0] - rightArmholeMid[0],
    rightCuffMid[1] - rightArmholeMid[1],
    0.014,
  ]);
  const leftAttach: Vec3 = [leftArmholeMid[0], leftArmholeMid[1], halfDepth * 0.02];
  const rightAttach: Vec3 = [rightArmholeMid[0], rightArmholeMid[1], halfDepth * 0.02];
  const sleeveAttachT = clamp01(((leftArmholeMid[1] + rightArmholeMid[1]) / 2) / Math.max(height, 1e-6));
  const rupper = clamp(
    radiusFromCircumference(m.sleeveUpper),
    halfDepth * 0.14,
    halfDepth * 0.58,
  );
  const rcuff = clamp(
    radiusFromCircumference(m.sleeveCuff),
    halfDepth * 0.12,
    halfDepth * 0.52,
  );
  const sleeveElbowRadius = radiusFromCircumference((m.sleeveUpper + m.sleeveCuff) / 2);
  const relbow = clamp(
    Math.max(sleeveElbowRadius, Math.max(rupper, rcuff) * 1.03),
    Math.min(rupper, rcuff),
    Math.max(rupper, rcuff) * 1.12,
  );

  const ELBOW_T = 0.48;
  function sleeveRadiusFn(t: number): number {
    return t <= ELBOW_T
      ? lerp(rupper, relbow, t / ELBOW_T)
      : lerp(relbow, rcuff, (t - ELBOW_T) / (1 - ELBOW_T));
  }

  // Манжета
  const cuffLen      = Math.min(sleeveLen * 0.25, Math.max(state.sleeves.cuffHeight * CM, sleeveLen * 0.07));
  const cuffStartOff = Math.max(0, sleeveLen - cuffLen);
  const cuffStartT   = sleeveLen > 0 ? cuffStartOff / sleeveLen : 0;

  const pointAlongSleeve = (
    attach: Vec3,
    dir: Vec3,
    dist: number,
  ): Vec3 => {
    const t   = sleeveLen > 0 ? dist / sleeveLen : 0;
    const sb  = smoothstep(0, 0.14, t);
    const yP  = t * lerp(0.9, 1, sb);
    const zP  = t * lerp(0.94, 1, sb);
    const drp = Math.sin(Math.PI * clamp01(t)) * sleeveLen * 0.004;
    return [
      attach[0] + dir[0] * dist,
      attach[1] + dir[1] * yP * sleeveLen - drp,
      attach[2] + dir[2] * zP * sleeveLen,
    ];
  };

  const cuffRadiusFn = (t: number) => sleeveRadiusFn(lerp(cuffStartT, 1, t));

  const view      = state.view;
  const leftKey : MaterialKey = view === "three-quarter-right" ? "sleeve-far"  : "sleeve-near";
  const rightKey: MaterialKey = view === "three-quarter-left"  ? "sleeve-far"  : "sleeve-near";
  const leftLayer  = view === "three-quarter-right" ? 0 : 2;
  const rightLayer = view === "three-quarter-left"  ? 0 : 2;

  // ── Воротник ──────────────────────────────────────────────────────────────
  const rawCollarH = m.collarHeight * CM;
  const collarHeight =
    state.collarStyle === "crew"        ? Math.min(rawCollarH, 0.22)
    : state.collarStyle === "mock-neck" ? Math.min(rawCollarH, 0.46)
    : state.collarStyle === "v-neck"    ? Math.min(rawCollarH, 0.10)
    :                                     Math.min(rawCollarH, 0.98);

  // Воротник начинается у верхнего края тела (где dome заканчивается = горловина)
  // y при t=1 c учётом frontness=1: height - height*0.028 = height*0.972
  // Ставим чуть ниже, чтобы воротник перекрывал краешек горловины (нет щели)
  const collarBottomY = height * 0.968 - collarHeight * 0.08;

  // ── Камера ────────────────────────────────────────────────────────────────
  const totalHalfWidth = Math.max(
    shoulderHW,
    Math.abs(leftAttach[0]) + Math.abs(leftDir[0]) * sleeveLen + rcuff,
    Math.abs(rightAttach[0]) + Math.abs(rightDir[0]) * sleeveLen + rcuff,
  );
  const flatNeckline = state.collarStyle === "crew" || state.collarStyle === "v-neck";
  const activeNeckDepth = state.collarStyle === "v-neck" ? neckCutDepth * 1.22 : neckCutDepth;
  const collarSurfaces: RenderSurface[] = flatNeckline
    ? [
        buildNeckInteriorSurface(
          "neck-interior",
          2.9,
          neckRA * 0.96,
          activeNeckDepth,
          neckSideY,
          neckFrontZ,
          neckBackZ,
          N_NECK_CURVE,
          N_COLLAR_SEGS,
        ),
        buildCrewNeckTrimSurface(
          "collar",
          3.15,
          neckRA,
          activeNeckDepth,
          neckSideY,
          neckFrontZ,
          crewTrimWidth,
          N_NECK_CURVE,
          N_NECK_BAND,
        ),
      ]
    : [
        buildNeckInteriorSurface(
          "neck-interior",
          2.9,
          neckRA * 0.9,
          neckCutDepth * 0.62,
          neckSideY,
          neckFrontZ,
          neckBackZ,
          N_NECK_CURVE,
          N_COLLAR_SEGS,
        ),
        buildCollarBand("collar", "collar", 3,
          neckRA, neckRB, collarHeight, collarBottomY,
          N_COLLAR_ANG, N_COLLAR_SEGS),
      ];

  // ── Поверхности ───────────────────────────────────────────────────────────
  const surfaces: RenderSurface[] = [
    // 1. Тело — тюб с плечевым куполом (нет дыры, нет отдельного cap)
    buildBodyTube(
      "body", "body-front", 1,
      height, bodyWidthFn, bodyDepthFn,
      neckCutDepth, shoulderDrop, neckSideY, neckHalfAngle,
      N_BODY_ANG, N_BODY_H,
    ),

    buildShoulderBlendSurface("shoulder-blend-left", "body-side", leftLayer === 0 ? 0.7 : 2.18,
      -1, height, bodyWidthFn, bodyDepthFn, neckCutDepth, shoulderDrop, sleeveAttachT,
      leftAttach, leftDir, sleeveRadiusFn, sleeveLen,
      N_SHOULDER_ARC, N_SHOULDER_BLEND),
    buildShoulderBlendSurface("shoulder-blend-right", "body-side", rightLayer === 0 ? 0.7 : 2.18,
      1, height, bodyWidthFn, bodyDepthFn, neckCutDepth, shoulderDrop, sleeveAttachT,
      rightAttach, rightDir, sleeveRadiusFn, sleeveLen,
      N_SHOULDER_ARC, N_SHOULDER_BLEND),

    // 2. Рукава
    buildTaperedTube("sleeve-left",  leftKey,  leftLayer,
      leftAttach,  leftDir,  sleeveRadiusFn, sleeveLen, N_SIDES, N_SEGS),
    buildTaperedTube("sleeve-right", rightKey, rightLayer,
      rightAttach, rightDir, sleeveRadiusFn, sleeveLen, N_SIDES, N_SEGS),

    // 3. Манжеты (опционально)
    ...(state.details.cuffs
      ? [
          buildTaperedTube("cuff-left",  "cuff", 3,
            pointAlongSleeve(leftAttach,  leftDir,  cuffStartOff),
            leftDir,  cuffRadiusFn, cuffLen, N_SIDES, N_CUFF_SEGS),
          buildTaperedTube("cuff-right", "cuff", 3,
            pointAlongSleeve(rightAttach, rightDir, cuffStartOff),
            rightDir, cuffRadiusFn, cuffLen, N_SIDES, N_CUFF_SEGS),
        ]
      : []),

    // 4. Воротник: сидит на горловине тюба
    ...collarSurfaces,
  ];

  return {
    surfaces,
    camera: buildCamera(view, m.garmentLength, totalHalfWidth),
  };
}
