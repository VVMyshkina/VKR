import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import * as THREE from "three";
import type {
  CollarStyle,
  ColorMode,
  DetailSettings,
  GarmentRenderModel,
  MaterialKey,
  PatternPreset,
  PatternSettings,
  StripeDirection,
  SweaterPart,
  TrimPatternKind,
  YarnProfile,
} from "../model/types";

// Актуальный WebGL-renderer редактора. Он берёт GarmentRenderModel из
// buildGarmentShell3D, создаёт Three.js сцену, применяет процедурную тканевую
// текстуру и даёт пользователю вращать модель без смены отдельных left/right видов.

const PART_BY_MATERIAL: Record<MaterialKey, SweaterPart | null> = {
  "body-front": "body",
  "body-back": "body",
  "body-side": "body",
  "sleeve-near": "sleeves",
  "sleeve-far": "sleeves",
  cuff: "sleeves",
  collar: "collar",
  "collar-interior": "collar",
};

const TEXTURE_SIZE = 512;
const DEFAULT_DETAILS: DetailSettings = {
  hemRib: true,
  cuffs: true,
  pockets: false,
  neckTrim: false,
  accentPanel: false,
  pocketWidth: 12,
  pocketHeight: 12,
  pocketColor: "#A86A49",
  accentPanelColor: "#7E5034",
  accentPanelWidth: 20,
  accentPanelHeight: 10,
};

type SweaterWebGLCanvasProps = {
  activePart: SweaterPart;
  collarStyle: CollarStyle;
  className?: string;
  details: DetailSettings;
  fallback?: ReactNode;
  model: GarmentRenderModel;
  onSelectPart: (part: SweaterPart) => void;
  pattern: PatternSettings;
  yarn: YarnProfile;
};

type Rgb = {
  r: number;
  g: number;
  b: number;
};

type FabricTexturePattern = {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  colorMode: ColorMode;
  stripeCount: number;
  stripeDirection: StripeDirection;
  stripeWidth: number;
  textureScale: number;
  patternKind: PatternPreset | TrimPatternKind;
  trim: boolean;
};

const hexToRgb = (hex: string): Rgb => {
  const value = hex.replace("#", "");
  const normalized = value.length === 3 ? value.split("").map((item) => item + item).join("") : value;
  const numeric = Number.parseInt(normalized, 16);

  if (!Number.isFinite(numeric)) {
    return { r: 216, g: 131, b: 194 };
  }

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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const isSeparateCollarStyle = (collarStyle: CollarStyle) =>
  collarStyle === "mock-neck" || collarStyle === "turtleneck";

const texturePatternFromZone = (
  zone: PatternSettings["zones"]["body"],
): FabricTexturePattern => ({
  primaryColor: zone.primaryColor,
  secondaryColor: zone.secondaryColor,
  accentColor: zone.accentColor,
  colorMode: zone.colorMode,
  stripeCount: zone.stripeCount,
  stripeDirection: zone.stripeDirection,
  stripeWidth: zone.stripeWidth,
  textureScale: zone.textureScale,
  patternKind: zone.preset,
  trim: false,
});

const texturePatternFromTrim = (
  trim: PatternSettings["trims"]["hem"],
  fallback: PatternSettings["zones"]["body"],
): FabricTexturePattern => ({
  primaryColor: trim.primaryColor,
  secondaryColor: trim.secondaryColor,
  accentColor: fallback.accentColor,
  colorMode: "solid",
  stripeCount: fallback.stripeCount,
  stripeDirection: fallback.stripeDirection,
  stripeWidth: fallback.stripeWidth,
  textureScale: trim.textureScale,
  patternKind: trim.pattern,
  trim: true,
});

const getFabricTexturePattern = (
  pattern: PatternSettings,
  details: DetailSettings,
  materialKey: MaterialKey,
  collarStyle: CollarStyle,
): FabricTexturePattern => {
  const hasSeparateCollar = isSeparateCollarStyle(collarStyle);

  if (materialKey === "sleeve-near" || materialKey === "sleeve-far") {
    return texturePatternFromZone(pattern.zones.sleeves);
  }

  if (materialKey === "cuff") {
    return details.cuffs
      ? texturePatternFromTrim(pattern.trims.cuffs, pattern.zones.sleeves)
      : texturePatternFromZone(pattern.zones.sleeves);
  }

  if (materialKey === "collar") {
    if (hasSeparateCollar) {
      return texturePatternFromZone(pattern.zones.collar);
    }

    return details.neckTrim
      ? texturePatternFromTrim(pattern.trims.neckline, pattern.zones.body)
      : texturePatternFromZone(pattern.zones.body);
  }

  if (materialKey === "collar-interior") {
    return texturePatternFromZone(hasSeparateCollar ? pattern.zones.collar : pattern.zones.body);
  }

  return texturePatternFromZone(pattern.zones.body);
};

const roundedRect = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) => {
  const r = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
};

// Рисует повторяемый stitch pattern на canvas texture. Это не декоративный SVG,
// а source texture для THREE.CanvasTexture, которая используется и как color map,
// и как bump map материала.
const drawStitchTexture = (
  context: CanvasRenderingContext2D,
  pattern: FabricTexturePattern,
  yarn: YarnProfile,
  width: number,
  height: number,
  materialKey: MaterialKey,
) => {
  const cell = Math.max(10, Math.min(24, yarn.textureScale * pattern.textureScale * 0.86));
  const cellHeight = cell * 1.22;
  // Более выраженный контраст петель — лучше виден через bump map и при освещении
  const light  = 0.18 + yarn.contrast * 0.22;
  const shadow = 0.10 + yarn.contrast * 0.14;
  const rotation = materialKey === "collar" || materialKey === "cuff" ? Math.PI / 2 : 0;

  context.save();
  context.translate(width / 2, height / 2);
  context.rotate(rotation);
  context.translate(-width / 2, -height / 2);
  context.lineCap = "round";
  context.lineJoin = "round";

  for (let y = -cellHeight; y < height + cellHeight; y += cellHeight) {
    for (let x = -cell; x < width + cell; x += cell) {
      const isRib =
        pattern.patternKind === "decorative-rib" ||
        pattern.patternKind === "rib-1x1" ||
        pattern.patternKind === "rib-2x2" ||
        pattern.patternKind === "english-rib";

      if (isRib) {
        context.strokeStyle = `rgba(255,255,255,${light})`;
        context.lineWidth = Math.max(0.8, cell * 0.045);
        context.beginPath();
        context.moveTo(x + cell * 0.32, y);
        context.lineTo(x + cell * 0.32, y + cellHeight);
        context.moveTo(x + cell * (pattern.patternKind === "rib-2x2" ? 0.52 : 0.72), y);
        context.lineTo(x + cell * (pattern.patternKind === "rib-2x2" ? 0.52 : 0.72), y + cellHeight);
        context.stroke();

        context.strokeStyle = `rgba(0,0,0,${shadow})`;
        context.lineWidth = Math.max(0.55, cell * 0.03);
        context.beginPath();
        context.moveTo(x + cell * 0.14, y);
        context.lineTo(x + cell * 0.14, y + cellHeight);
        context.stroke();
        continue;
      }

      if (pattern.patternKind === "pearl") {
        context.fillStyle = `rgba(255,255,255,${light})`;
        context.beginPath();
        context.arc(x + cell * 0.35, y + cellHeight * 0.34, cell * 0.08, 0, Math.PI * 2);
        context.arc(x + cell * 0.75, y + cellHeight * 0.72, cell * 0.075, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = `rgba(0,0,0,${shadow})`;
        context.beginPath();
        context.arc(x + cell * 0.25, y + cellHeight * 0.74, cell * 0.055, 0, Math.PI * 2);
        context.fill();
        continue;
      }

      if (pattern.patternKind === "cable") {
        context.strokeStyle = `rgba(255,255,255,${light + 0.04})`;
        context.lineWidth = Math.max(0.9, cell * 0.055);
        context.beginPath();
        context.moveTo(x + cell * 0.22, y);
        context.bezierCurveTo(
          x + cell * 0.62,
          y + cellHeight * 0.34,
          x + cell * 0.38,
          y + cellHeight * 0.68,
          x + cell * 0.78,
          y + cellHeight,
        );
        context.moveTo(x + cell * 0.78, y);
        context.bezierCurveTo(
          x + cell * 0.38,
          y + cellHeight * 0.34,
          x + cell * 0.62,
          y + cellHeight * 0.68,
          x + cell * 0.22,
          y + cellHeight,
        );
        context.stroke();
        continue;
      }

      if (pattern.patternKind === "diamonds-honeycomb") {
        context.strokeStyle = `rgba(255,255,255,${light})`;
        context.lineWidth = Math.max(0.7, cell * 0.04);
        context.beginPath();
        context.moveTo(x + cell * 0.5, y + cellHeight * 0.08);
        context.lineTo(x + cell * 0.9, y + cellHeight * 0.5);
        context.lineTo(x + cell * 0.5, y + cellHeight * 0.92);
        context.lineTo(x + cell * 0.1, y + cellHeight * 0.5);
        context.closePath();
        context.stroke();
        context.strokeStyle = `rgba(0,0,0,${shadow})`;
        context.lineWidth = Math.max(0.55, cell * 0.026);
        context.beginPath();
        context.moveTo(x + cell * 0.5, y + cellHeight * 0.08);
        context.lineTo(x + cell * 0.1, y + cellHeight * 0.5);
        context.stroke();
        continue;
      }

      if (pattern.patternKind === "jacquard") {
        context.fillStyle = `rgba(255,255,255,${light * 0.9})`;
        context.fillRect(x + cell * 0.16, y + cellHeight * 0.16, cell * 0.2, cell * 0.2);
        context.fillRect(x + cell * 0.64, y + cellHeight * 0.62, cell * 0.2, cell * 0.2);
        context.strokeStyle = `rgba(0,0,0,${shadow})`;
        context.lineWidth = Math.max(0.55, cell * 0.028);
        context.beginPath();
        context.moveTo(x + cell * 0.54, y + cellHeight * 0.22);
        context.lineTo(x + cell * 0.82, y + cellHeight * 0.5);
        context.moveTo(x + cell * 0.82, y + cellHeight * 0.22);
        context.lineTo(x + cell * 0.54, y + cellHeight * 0.5);
        context.stroke();
        continue;
      }

      if (pattern.patternKind === "lace") {
        context.strokeStyle = `rgba(255,255,255,${light})`;
        context.lineWidth = Math.max(0.65, cell * 0.038);
        context.beginPath();
        context.arc(x + cell * 0.5, y + cellHeight * 0.42, cell * 0.17, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = `rgba(0,0,0,${shadow * 1.15})`;
        context.beginPath();
        context.arc(x + cell * 0.5, y + cellHeight * 0.42, cell * 0.08, 0, Math.PI * 2);
        context.fill();
        continue;
      }

      context.strokeStyle = `rgba(255,255,255,${light})`;
      context.lineWidth = Math.max(0.65, cell * 0.04);
      context.beginPath();
      context.moveTo(x + cell * 0.2, y + cellHeight * 0.66);
      context.bezierCurveTo(
        x + cell * 0.34,
        y + cellHeight * 0.42,
        x + cell * 0.42,
        y + cellHeight * 0.22,
        x + cell * 0.5,
        y + cellHeight * 0.16,
      );
      context.bezierCurveTo(
        x + cell * 0.58,
        y + cellHeight * 0.22,
        x + cell * 0.66,
        y + cellHeight * 0.42,
        x + cell * 0.8,
        y + cellHeight * 0.66,
      );
      context.stroke();

      context.strokeStyle = `rgba(0,0,0,${shadow})`;
      context.lineWidth = Math.max(0.55, cell * 0.028);
      context.beginPath();
      context.moveTo(x + cell * 0.25, y + cellHeight * 0.72);
      context.quadraticCurveTo(x + cell * 0.5, y + cellHeight * 0.5, x + cell * 0.75, y + cellHeight * 0.72);
      context.stroke();
    }
  }

  context.restore();
};

// Собирает полноценную тканевую texture map: базовый цвет, stripes/color-block,
// тонкие волокна, петли, резинку, декоративные детали и fuzz.
const createFabricTexture = (
  pattern: PatternSettings,
  detailsInput: DetailSettings | undefined,
  yarn: YarnProfile,
  materialKey: MaterialKey,
  collarStyle: CollarStyle,
) => {
  const details = detailsInput ?? DEFAULT_DETAILS;
  const fabricPattern = getFabricTexturePattern(pattern, details, materialKey, collarStyle);
  const hasSeparateCollar = isSeparateCollarStyle(collarStyle);
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;

  const context = canvas.getContext("2d");
  if (!context) return undefined;

  const isBodyFront = materialKey === "body-front";
  const isBody = materialKey === "body-front" || materialKey === "body-back" || materialKey === "body-side";
  const isInterior = materialKey === "collar-interior";
  const isTrim = fabricPattern.trim;
  const baseColor = isInterior && hasSeparateCollar
    ? mix(fabricPattern.primaryColor, "#070712", 0.82)
    : fabricPattern.trim
      ? mix(fabricPattern.primaryColor, fabricPattern.secondaryColor, 0.34)
      : fabricPattern.primaryColor;
  const w = canvas.width;
  const h = canvas.height;

  context.fillStyle = baseColor;
  context.fillRect(0, 0, w, h);

  if (isInterior && hasSeparateCollar) {
    const innerShadow = context.createLinearGradient(0, 0, 0, h);
    innerShadow.addColorStop(0, "rgba(0,0,0,0.86)");
    innerShadow.addColorStop(0.52, rgba(fabricPattern.primaryColor, 0.12));
    innerShadow.addColorStop(1, "rgba(0,0,0,0.94)");
    context.fillStyle = innerShadow;
    context.fillRect(0, 0, w, h);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;

    return texture;
  }

  // Базовая волокнистая структура пряжи (вертикальные и горизонтальные нити)
  context.lineWidth = 1;
  for (let x = 0; x < w; x += 4) {
    const wobble = Math.sin(x * 0.37) * 1.1;
    context.strokeStyle = `rgba(255,255,255,${0.032 + yarn.fuzz * 0.028})`;
    context.beginPath();
    context.moveTo(x + wobble, 0);
    context.lineTo(x - wobble, h);
    context.stroke();

    context.strokeStyle = `rgba(0,0,0,${0.022 + yarn.contrast * 0.024})`;
    context.beginPath();
    context.moveTo(x + 2 - wobble, 0);
    context.lineTo(x + 2 + wobble, h);
    context.stroke();
  }

  for (let y = 0; y < h; y += 6) {
    const wobble = Math.cos(y * 0.29) * 0.9;
    context.strokeStyle = `rgba(255,255,255,${0.020 + yarn.fuzz * 0.018})`;
    context.beginPath();
    context.moveTo(0, y + wobble);
    context.lineTo(w, y - wobble);
    context.stroke();
  }

  if (fabricPattern.colorMode === "stripes") {
    const count = Math.max(2, fabricPattern.stripeCount);
    const horizontal = fabricPattern.stripeDirection === "horizontal";
    const extent = (horizontal ? h : w) / count;
    const stripeRatio = fabricPattern.stripeWidth / 100;

    for (let index = 0; index < count; index += 1) {
      if (index % 2 !== 0) continue;
      context.fillStyle = rgba(fabricPattern.secondaryColor, isTrim ? 0.82 : 0.9);
      if (horizontal) {
        context.fillRect(0, index * extent, w, extent * stripeRatio);
      } else {
        context.fillRect(index * extent, 0, extent * stripeRatio, h);
      }
    }
  }

  if (fabricPattern.colorMode === "color-block") {
    context.fillStyle = rgba(fabricPattern.secondaryColor, isTrim ? 0.72 : 0.86);
    context.fillRect(0, 0, w, isBody ? h * 0.36 : h * 0.5);
    context.fillStyle = rgba(fabricPattern.accentColor, 0.18);
    context.fillRect(0, isBody ? h * 0.36 : h * 0.48, w, h * 0.08);
  }

  drawStitchTexture(context, fabricPattern, yarn, w, h, materialKey);

  if (materialKey === "body-side") {
    const shoulderLight = context.createLinearGradient(0, 0, w, h * 0.62);
    shoulderLight.addColorStop(0, rgba("#ffffff", 0.035 + yarn.contrast * 0.02));
    shoulderLight.addColorStop(0.42, rgba("#ffffff", 0.012));
    shoulderLight.addColorStop(1, rgba("#000000", 0.035 + yarn.contrast * 0.018));
    context.fillStyle = shoulderLight;
    context.fillRect(0, 0, w, h * 0.62);
    context.lineWidth = 1.1;
    for (let offset = -h; offset < w + h; offset += 14) {
      context.strokeStyle = rgba("#ffffff", 0.014 + yarn.fuzz * 0.012);
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset + h * 0.42, h * 0.52);
      context.stroke();
      context.strokeStyle = rgba("#000000", 0.012 + yarn.contrast * 0.012);
      context.beginPath();
      context.moveTo(offset + 5, h * 0.04);
      context.lineTo(offset + h * 0.42 + 5, h * 0.56);
      context.stroke();
    }
  }

  if (isBody && details.hemRib) {
    context.fillStyle = rgba(fabricPattern.secondaryColor, 0.34);
    context.fillRect(0, h * 0.82, w, h * 0.18);
    context.save();
    context.translate(0, h * 0.82);
    drawStitchTexture(context, { ...fabricPattern, patternKind: "rib-1x1", trim: true }, yarn, w, h * 0.18, "cuff");
    context.restore();
  }

  if (isBodyFront && details.accentPanel) {
    const panelWidth = clamp(details.accentPanelWidth / 58, 0.16, 0.5);
    const panelHeight = clamp(details.accentPanelHeight / 70, 0.08, 0.28);
    roundedRect(context, w * (0.5 - panelWidth / 2), h * 0.32, w * panelWidth, h * panelHeight, 18);
    context.fillStyle = rgba(details.accentPanelColor, 0.72);
    context.fill();
  }

  if (isBodyFront && details.pockets) {
    const pocketWidth = clamp(details.pocketWidth / 58, 0.12, 0.26);
    const pocketHeight = clamp(details.pocketHeight / 70, 0.09, 0.22);
    context.fillStyle = rgba(details.pocketColor, 0.78);
    roundedRect(context, w * 0.2, h * 0.62, w * pocketWidth, h * pocketHeight, 16);
    context.fill();
    roundedRect(context, w * (0.8 - pocketWidth), h * 0.62, w * pocketWidth, h * pocketHeight, 16);
    context.fill();
    context.strokeStyle = rgba("#ffffff", 0.38);
    context.lineWidth = 4;
    roundedRect(context, w * 0.2, h * 0.62, w * pocketWidth, h * pocketHeight, 16);
    context.stroke();
    roundedRect(context, w * (0.8 - pocketWidth), h * 0.62, w * pocketWidth, h * pocketHeight, 16);
    context.stroke();
  }

  if (yarn.fuzz > 0.05) {
    // Пушистые волоконца на поверхности (ворс пряжи)
    context.fillStyle = `rgba(255,255,255,${Math.min(0.06, yarn.fuzz * 0.08)})`;
    for (let i = 0; i < 320; i += 1) {
      const x = (Math.sin(i * 97.1) * 0.5 + 0.5) * w;
      const y = (Math.sin(i * 43.7 + 1.4) * 0.5 + 0.5) * h;
      context.beginPath();
      context.arc(x, y, 0.4 + yarn.fuzz * 1.4, 0, Math.PI * 2);
      context.fill();
    }
    // Более тёмные ямки (углубления между нитями при высоком fuzz)
    context.fillStyle = `rgba(0,0,0,${Math.min(0.04, yarn.fuzz * 0.05)})`;
    for (let i = 0; i < 160; i += 1) {
      const x = (Math.sin(i * 53.3 + 2.1) * 0.5 + 0.5) * w;
      const y = (Math.sin(i * 71.9 + 0.7) * 0.5 + 0.5) * h;
      context.beginPath();
      context.arc(x, y, 0.3 + yarn.fuzz * 0.8, 0, Math.PI * 2);
      context.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return texture;
};

// Three.js ресурсы нужно явно освобождать, иначе при частых изменениях мерок
// будут накапливаться geometry/material/texture объекты.
const disposeMaterial = (material: THREE.Material) => {
  const mappedMaterial = material as THREE.MeshPhysicalMaterial;
  mappedMaterial.map?.dispose();
  material.dispose();
};

const disposeMeshes = (root: THREE.Object3D | null, meshes: THREE.Mesh[]) => {
  for (const mesh of meshes) {
    root?.remove(mesh);
    mesh.geometry.dispose();

    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(disposeMaterial);
    } else {
      disposeMaterial(mesh.material);
    }
  }
};

export function SweaterWebGLCanvas({
  activePart,
  collarStyle,
  className,
  details,
  fallback,
  model,
  onSelectPart,
  pattern,
  yarn,
}: SweaterWebGLCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const garmentGroupRef = useRef<THREE.Group | null>(null);
  const meshesRef = useRef<THREE.Mesh[]>([]);
  const renderSceneRef = useRef<() => void>(() => undefined);
  const dragRef = useRef({ active: false, dragged: false, pointerId: -1, x: 0, y: 0 });
  const suppressClickRef = useRef(false);
  const [renderFailed, setRenderFailed] = useState(false);

  // Инициализация WebGL-контекста: renderer, scene, camera, soft light rig,
  // resize observer и обработка потери WebGL-контекста.
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer | null = null;
    let resizeObserver: ResizeObserver | null = null;

    try {
      const width = container.clientWidth || 980;
      const height = container.clientHeight || 780;

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.setClearColor(0xffffff, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.className = "sweater-editor__webgl-surface";
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 200);
      cameraRef.current = camera;

      const garmentGroup = new THREE.Group();
      garmentGroup.name = "sweater-model-root";
      scene.add(garmentGroup);
      garmentGroupRef.current = garmentGroup;

      // Освещение: мягкий полусферный свет + ключевой + заполняющий + обводной
      scene.add(new THREE.HemisphereLight(0xffffff, 0xc8b8c0, 1.32));
      scene.add(new THREE.AmbientLight(0xffffff, 0.18));

      const key = new THREE.DirectionalLight(0xfffcf4, 0.88);
      key.position.set(-2.8, 4.2, 5.6);
      scene.add(key);

      const fill = new THREE.DirectionalLight(0xf0eaff, 0.52);
      fill.position.set(3.5, 1.2, 3.2);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0xfff5ee, 0.24);
      rim.position.set(0.5, 2.0, -4.5);
      scene.add(rim);

      const renderScene = () => {
        const currentRenderer = rendererRef.current;
        const currentScene = sceneRef.current;
        const currentCamera = cameraRef.current;
        if (currentRenderer && currentScene && currentCamera) {
          currentRenderer.render(currentScene, currentCamera);
        }
      };
      renderSceneRef.current = renderScene;

      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;

        const { width: nextWidth, height: nextHeight } = entry.contentRect;
        if (nextWidth <= 0 || nextHeight <= 0) return;

        renderer?.setSize(nextWidth, nextHeight, false);
        camera.aspect = nextWidth / nextHeight;
        camera.updateProjectionMatrix();
        renderScene();
      });
      resizeObserver.observe(container);

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        setRenderFailed(true);
      };
      renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
      renderScene();

      return () => {
        renderer?.domElement.removeEventListener("webglcontextlost", handleContextLost);
        resizeObserver?.disconnect();
        disposeMeshes(sceneRef.current, meshesRef.current);
        meshesRef.current = [];

        if (renderer?.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }

        renderer?.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        garmentGroupRef.current = null;
        renderSceneRef.current = () => undefined;
      };
    } catch {
      renderer?.dispose();
      garmentGroupRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      setRenderFailed(true);
      return undefined;
    }
  }, []);

  // Пересборка mesh-объектов при изменении state-derived model, активной части,
  // цвета, пряжи или деталей. Сцена остаётся той же, меняются только surfaces.
  useEffect(() => {
    if (renderFailed) return;

    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const garmentGroup = garmentGroupRef.current;
    if (!scene || !camera) return;

    disposeMeshes(garmentGroup ?? scene, meshesRef.current);
    meshesRef.current = [];

    const nextMeshes: THREE.Mesh[] = [];

    for (const surface of model.surfaces) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(surface.vertices, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(surface.normals, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(surface.uvs, 2));
      geometry.setIndex(new THREE.BufferAttribute(surface.indices, 1));
      geometry.computeVertexNormals();
      geometry.normalizeNormals();
      geometry.computeBoundingSphere();

      const part = PART_BY_MATERIAL[surface.materialKey];
      const isActive = part === activePart;
      const isShoulderBlend = surface.id.startsWith("shoulder-blend");
      const materialPattern = getFabricTexturePattern(pattern, details, surface.materialKey, collarStyle);
      const texture = createFabricTexture(pattern, details, yarn, surface.materialKey, collarStyle);
      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(1, 1, 1),
        emissive: new THREE.Color(isActive ? materialPattern.accentColor : "#000000"),
        emissiveIntensity: isActive ? 0.055 : 0,
        map: texture,
        bumpMap: texture,
        // Более выраженный рельеф ткани: хорошо виден при боковом освещении
        bumpScale: 0.020 + yarn.contrast * 0.016,
        metalness: 0,
        // Мягкая пряжа = чуть более матовая; жёсткая = более глянцевая
        roughness: 0.78 + (1 - yarn.stiffness) * 0.14,
        // Sheen — бархатистый отлив трикотажа
        sheen: 0.32 + yarn.fuzz * 0.38,
        sheenColor: new THREE.Color(materialPattern.primaryColor).multiplyScalar(0.85),
        sheenRoughness: 0.78 + yarn.fuzz * 0.1,
        side: THREE.DoubleSide,
      });
      if (isShoulderBlend) {
        material.depthTest = false;
        material.depthWrite = false;
      }

      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = surface.layer;
      mesh.userData["materialKey"] = surface.materialKey;
      (garmentGroup ?? scene).add(mesh);
      nextMeshes.push(mesh);
    }

    meshesRef.current = nextMeshes;

    const cam = model.camera;
    camera.fov = cam.fovDeg;
    camera.position.set(cam.position[0], cam.position[1], cam.position[2]);
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    camera.updateProjectionMatrix();
    renderSceneRef.current();
  }, [activePart, collarStyle, details, model, pattern, renderFailed, yarn]);

  // Hit-testing для выбора части модели. Raycaster работает по тем же meshes,
  // которые отображаются в сцене, а materialKey маппится обратно на SweaterPart.
  const selectHitPart = (clientX: number, clientY: number) => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    if (!container || !camera || meshesRef.current.length === 0) return;

    const rect = container.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    sceneRef.current?.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(meshesRef.current, false);

    if (hits.length === 0) return;

    const key = hits[0].object.userData["materialKey"] as MaterialKey;
    const part = PART_BY_MATERIAL[key];
    if (part) onSelectPart(part);
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    selectHitPart(event.clientX, event.clientY);
  };

  // Pointer drag вращает общий garmentGroup. Клик без заметного drag остаётся
  // выбором части модели через raycast.
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      dragged: false,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const group = garmentGroupRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId || !group) return;

    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (dx === 0 && dy === 0) return;

    event.preventDefault();
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.dragged = drag.dragged || Math.abs(dx) + Math.abs(dy) > 2;

    group.rotation.y += dx * 0.008;
    group.rotation.x = clamp(group.rotation.x + dy * 0.004, -0.34, 0.28);
    renderSceneRef.current();
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    suppressClickRef.current = drag.dragged;
    dragRef.current = { active: false, dragged: false, pointerId: -1, x: 0, y: 0 };

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;

    const rect = event.currentTarget.getBoundingClientRect();
    selectHitPart(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  if (renderFailed && fallback) {
    return <>{fallback}</>;
  }

  return (
    <div
      ref={mountRef}
      className={className ?? "sweater-editor__webgl-canvas"}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      aria-label="Объемный просмотр свитера"
      role="button"
      tabIndex={0}
      style={className ? undefined : { cursor: "grab", display: "block", minHeight: "680px", width: "100%" }}
    />
  );
}
