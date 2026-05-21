import type {
    BodyVolumeExtras,
    Bounds,
    CollarSurfaces,
    ConnectorSegment,
    Point,
    ShapeGeometry,
    SleeveGeometry,
    SweaterEditorState,
    SweaterGeometry,
    SweaterView,
} from "../model/types";
import { SIZE_BASES, YARN_PROFILES } from "../model/constants";

// SVG geometry engine. Он строит каноническую 2D-модель свитера в пикселях:
// корпус, рукава, воротник, детали, bounds и вспомогательные connectors.
// Этот файл обслуживает фронтальный SVG-view и остаётся fallback'ом для WebGL.

export const PX_PER_CM = 5.6;
const VIEWPORT_WIDTH = 980;
const VIEWPORT_HEIGHT = 780;
const CENTER_X = VIEWPORT_WIDTH / 2;
const BODY_TOP_Y = 120;
const cm = (value: number) => value * PX_PER_CM;

export const SWEATER_VIEWPORT = {
    width: VIEWPORT_WIDTH,
    height: VIEWPORT_HEIGHT,
    centerX: CENTER_X,
    bodyTopY: BODY_TOP_Y,
    pxPerCm: PX_PER_CM,
} as const;

type CubicSegment = {
    start: Point;
    cp1: Point;
    cp2: Point;
    end: Point;
};

type ProjectionConfig = {
    cos: number;
    sin: number;
    dir: -1 | 0 | 1;
    frontTransform: string;
    nearSide: "left" | "right" | "none";
    bodyDepth: number;
    sleeveDepth: number;
    collarDepth: number;
    verticalLift: number;
};

const BODY_OFFSET_CM = {
    neckTopInset: 1.18,
    waistCurveLift: 1.47,
    hemBleed: 1.18,
    dropShoulderChestBleed: 1.18,
} as const;

const sleeveOpeningWidthPx = (circumferenceCm: number) => cm(circumferenceCm / 2);

const CONSTRUCTION_OFFSETS_CM = {
    "set-in": {
        shoulderDrop: 1.2,
        shoulderExtension: 0,
        underarmLift: 0,
    },
    "raglan": {
        shoulderDrop: 0.9,
        shoulderExtension: 0,
        underarmLift: -0.74,
    },
    "drop-shoulder": {
        shoulderDrop: 0.7,
        shoulderExtension: 3.24,
        underarmLift: 0.88,
    },
    "modified-drop": {
        shoulderDrop: 0.9,
        shoulderExtension: 1.94,
        underarmLift: 0.44,
    },
} as const;

const SILHOUETTE_WAIST_INSET_CM = {
    classic: 0,
    oversized: -4.5,
    fitted: 6.0,
    cropped: -1.0,
} as const;

// Дополнительные модификаторы силуэта для более заметных визуальных различий
const SILHOUETTE_HEM_ADJUST_CM = {
    classic: 0,
    oversized: 3.5,   // более широкий подол
    fitted: -2.0,     // более узкий подол (облегание)
    cropped: 0.5,     // чуть шире
} as const;

const SILHOUETTE_LENGTH_FACTOR = {
    classic: 1.0,
    oversized: 1.0,
    fitted: 1.0,
    cropped: 0.82,    // укороченный силуэт
} as const;

const point = (x: number, y: number): Point => ({ x, y });
const add = (a: Point, b: Point): Point => point(a.x + b.x, a.y + b.y);
const sub = (a: Point, b: Point): Point => point(a.x - b.x, a.y - b.y);
const scale = (value: Point, factor: number): Point => point(value.x * factor, value.y * factor);
const midpoint = (a: Point, b: Point): Point => point((a.x + b.x) / 2, (a.y + b.y) / 2);
const lerpPoint = (from: Point, to: Point, t: number): Point =>
    point(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
const mirrorPoint = (value: Point, axisX: number): Point => point(axisX + (axisX - value.x), value.y);
const normalize = (value: Point): Point => {
    const length = Math.hypot(value.x, value.y) || 1;
    return point(value.x / length, value.y / length);
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const radial = (origin: Point, angleDeg: number, distance: number): Point => {
    const angle = (angleDeg * Math.PI) / 180;
    return point(origin.x + Math.cos(angle) * distance, origin.y + Math.sin(angle) * distance);
};
const projectPointToLine = (value: Point, lineOrigin: Point, lineDir: Point) => {
    const normalizedDir = normalize(lineDir);
    const run = dot(sub(value, lineOrigin), normalizedDir);
    return add(lineOrigin, scale(normalizedDir, run));
};
const getDownwardNormal = (value: Point) => {
    const candidateA = normalize(point(-value.y, value.x));
    const candidateB = normalize(point(value.y, -value.x));
    return candidateA.y >= candidateB.y ? candidateA : candidateB;
};
const getBaseSleeveAxis = (
    construction: SweaterEditorState["construction"],
    side: "left" | "right",
) => {
    const baseAngle =
        construction === "raglan"
            ? side === "left"
                ? 160
                : 20
            : construction === "drop-shoulder"
                ? side === "left"
                    ? 152
                    : 28
                : side === "left"
                    ? 154
                    : 26;

    return normalize(radial(point(0, 0), baseAngle, 100));
};
const solveOffsetLinePointAtX = (
    anchor: Point,
    lineDir: Point,
    offsetNormal: Point,
    offset: number,
    targetX: number,
) => {
    const dir = normalize(lineDir);
    const normal = normalize(offsetNormal);
    const safeDx = Math.abs(dir.x) < 0.001 ? (dir.x >= 0 ? 0.001 : -0.001) : dir.x;
    const t = (targetX - anchor.x - normal.x * offset) / safeDx;
    return add(add(anchor, scale(dir, t)), scale(normal, offset));
};
const solveRaglanCuffTop = (
    attachA: Point,
    attachB: Point,
    topDir: Point,
    cuffWidth: number,
    sleeveLength: number,
) => {
    const direction = normalize(topDir);
    let minT = 0;
    let maxT = sleeveLength * 2.2;

    const distanceAt = (t: number) => {
        const cuffTop = add(attachA, scale(direction, t));
        const cuffBottom = point(cuffTop.x, cuffTop.y + cuffWidth);
        return distance(cuffBottom, attachB);
    };

    while (distanceAt(maxT) < sleeveLength) {
        maxT *= 1.35;
        if (maxT > sleeveLength * 6) {
            break;
        }
    }

    for (let iteration = 0; iteration < 28; iteration += 1) {
        const midT = (minT + maxT) / 2;
        if (distanceAt(midT) < sleeveLength) {
            minT = midT;
        } else {
            maxT = midT;
        }
    }

    return add(attachA, scale(direction, (minT + maxT) / 2));
};
const cubicTo = (cp1: Point, cp2: Point, end: Point) =>
    `C ${cp1.x.toFixed(1)} ${cp1.y.toFixed(1)} ${cp2.x.toFixed(1)} ${cp2.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
const connectorToPath = (segment: ConnectorSegment, reverse = false) =>
    reverse ? cubicTo(segment.cp2, segment.cp1, segment.start) : cubicTo(segment.cp1, segment.cp2, segment.end);
const cubicSegmentToPath = (segment: CubicSegment, reverse = false) =>
    reverse ? cubicTo(segment.cp2, segment.cp1, segment.start) : cubicTo(segment.cp1, segment.cp2, segment.end);
const createLinearConnector = (
    key: ConnectorSegment["key"],
    start: Point,
    end: Point,
): ConnectorSegment => ({
    key,
    start,
    cp1: lerpPoint(start, end, 1 / 3),
    cp2: lerpPoint(start, end, 2 / 3),
    end,
});
const createRectPath = (x: number, y: number, width: number, height: number) =>
    `M ${x.toFixed(1)} ${y.toFixed(1)} L ${(x + width).toFixed(1)} ${y.toFixed(1)} L ${(x + width).toFixed(1)} ${(y + height).toFixed(1)} L ${x.toFixed(1)} ${(y + height).toFixed(1)} Z`;
const createRoundedRectPath = (x: number, y: number, width: number, height: number, radius: number) => {
    const r = Math.min(radius, width / 2, height / 2);
    return [
        `M ${(x + r).toFixed(1)} ${y.toFixed(1)}`,
        `L ${(x + width - r).toFixed(1)} ${y.toFixed(1)}`,
        `Q ${(x + width).toFixed(1)} ${y.toFixed(1)} ${(x + width).toFixed(1)} ${(y + r).toFixed(1)}`,
        `L ${(x + width).toFixed(1)} ${(y + height - r).toFixed(1)}`,
        `Q ${(x + width).toFixed(1)} ${(y + height).toFixed(1)} ${(x + width - r).toFixed(1)} ${(y + height).toFixed(1)}`,
        `L ${(x + r).toFixed(1)} ${(y + height).toFixed(1)}`,
        `Q ${x.toFixed(1)} ${(y + height).toFixed(1)} ${x.toFixed(1)} ${(y + height - r).toFixed(1)}`,
        `L ${x.toFixed(1)} ${(y + r).toFixed(1)}`,
        `Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)}`,
        "Z",
    ].join(" ");
};
const boundsFromPoints = (points: Point[]): Bounds => ({
    minX: Math.min(...points.map((item) => item.x)),
    minY: Math.min(...points.map((item) => item.y)),
    maxX: Math.max(...points.map((item) => item.x)),
    maxY: Math.max(...points.map((item) => item.y)),
});
const mergeBounds = (bounds: Bounds[]): Bounds => ({
    minX: Math.min(...bounds.map((item) => item.minX)),
    minY: Math.min(...bounds.map((item) => item.minY)),
    maxX: Math.max(...bounds.map((item) => item.maxX)),
    maxY: Math.max(...bounds.map((item) => item.maxY)),
});
const curveBounds = (segment: ConnectorSegment) =>
    boundsFromPoints([segment.start, segment.cp1, segment.cp2, segment.end]);
const cubicBounds = (segment: CubicSegment) =>
    boundsFromPoints([segment.start, segment.cp1, segment.cp2, segment.end]);
const createRoundNeckCurve = (left: Point, right: Point, depth: number) => {
    const centerX = (left.x + right.x) / 2;
    const halfWidth = (right.x - left.x) / 2;
    const mid = point(centerX, left.y + depth);
    const leftCp1 = point(centerX - halfWidth * 0.72, left.y + depth * 0.62);
    const leftCp2 = point(centerX - halfWidth * 0.22, left.y + depth);
    const rightCp1 = point(centerX + halfWidth * 0.22, right.y + depth);
    const rightCp2 = point(centerX + halfWidth * 0.72, right.y + depth * 0.62);

    return {
        start: left,
        end: right,
        mid,
        leftCp1,
        leftCp2,
        rightCp1,
        rightCp2,
        path: [
            `M ${left.x.toFixed(1)} ${left.y.toFixed(1)}`,
            cubicTo(leftCp1, leftCp2, mid),
            cubicTo(rightCp1, rightCp2, right),
        ].join(" "),
        reversePath: [
            `C ${rightCp2.x.toFixed(1)} ${rightCp2.y.toFixed(1)} ${rightCp1.x.toFixed(1)} ${rightCp1.y.toFixed(1)} ${mid.x.toFixed(1)} ${mid.y.toFixed(1)}`,
            `C ${leftCp2.x.toFixed(1)} ${leftCp2.y.toFixed(1)} ${leftCp1.x.toFixed(1)} ${leftCp1.y.toFixed(1)} ${left.x.toFixed(1)} ${left.y.toFixed(1)}`,
        ].join(" "),
        points: [left, right, mid, leftCp1, leftCp2, rightCp1, rightCp2],
    };
};

// Преобразует 2D-точку в управляемую 2.5D-проекцию. z здесь не настоящий z-buffer,
// а художественная глубина для SVG fallback-режима.
const projectPoint = (value: Point, projection: ProjectionConfig, z = 0): Point => {
    if (projection.dir === 0) {
        return value;
    }

    return point(
        CENTER_X + (value.x - CENTER_X) * projection.cos + z * projection.sin * projection.dir,
        value.y + z * projection.verticalLift,
    );
};
const projectConnector = (segment: ConnectorSegment, projection: ProjectionConfig, z = 0): ConnectorSegment => ({
    ...segment,
    start: projectPoint(segment.start, projection, z),
    cp1: projectPoint(segment.cp1, projection, z),
    cp2: projectPoint(segment.cp2, projection, z),
    end: projectPoint(segment.end, projection, z),
});
const projectConnectorWithDepth = (
    segment: ConnectorSegment,
    projection: ProjectionConfig,
    startZ: number,
    endZ: number,
): ConnectorSegment => ({
    ...segment,
    start: projectPoint(segment.start, projection, startZ),
    cp1: projectPoint(segment.cp1, projection, startZ * 0.72 + endZ * 0.28),
    cp2: projectPoint(segment.cp2, projection, startZ * 0.28 + endZ * 0.72),
    end: projectPoint(segment.end, projection, endZ),
});
const projectCubicSegment = (segment: CubicSegment, projection: ProjectionConfig, z = 0): CubicSegment => ({
    start: projectPoint(segment.start, projection, z),
    cp1: projectPoint(segment.cp1, projection, z),
    cp2: projectPoint(segment.cp2, projection, z),
    end: projectPoint(segment.end, projection, z),
});
const projectCubicSegmentWithDepth = (
    segment: CubicSegment,
    projection: ProjectionConfig,
    startZ: number,
    endZ: number,
): CubicSegment => ({
    start: projectPoint(segment.start, projection, startZ),
    cp1: projectPoint(segment.cp1, projection, startZ * 0.7 + endZ * 0.3),
    cp2: projectPoint(segment.cp2, projection, startZ * 0.3 + endZ * 0.7),
    end: projectPoint(segment.end, projection, endZ),
});

// Возвращает параметры SVG-проекции для front/3-4 fallback. Актуальный 3D-view
// сейчас рендерится через WebGL, но эти параметры нужны для фронта и запасного SVG.
const getProjectionConfig = (state: SweaterEditorState, view: SweaterView): ProjectionConfig => {
    if (view === "front") {
        return {
            cos: 1,
            sin: 0,
            dir: 0,
            frontTransform: "",
            nearSide: "none",
            bodyDepth: 0,
            sleeveDepth: 0,
            collarDepth: 0,
            verticalLift: 0,
        };
    }

    const yarn = YARN_PROFILES.find((profile) => profile.id === state.yarnProfileId) ?? YARN_PROFILES[0];
    const angle = (20 * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dir = view === "three-quarter-left" ? -1 : 1;
    const frontTransform = `matrix(${cos.toFixed(4)} 0 0 1 ${(CENTER_X * (1 - cos)).toFixed(1)} 0)`;
    const thicknessBoost = 1 + yarn.thickness * 1.8;
    const baseDepth = cm(5.2) * thicknessBoost;

    return {
        cos,
        sin,
        dir,
        frontTransform,
        nearSide: view === "three-quarter-left" ? "left" : "right",
        bodyDepth: baseDepth,
        sleeveDepth: baseDepth * 1.02,
        collarDepth: baseDepth * 0.74,
        verticalLift: -0.09,
    };
};

// Маппинг проекции на группы SVG. Он задаёт, какие части получают общий transform,
// а какие рисуются отдельными depth-plane path'ами.
const getViewTransforms = (projection: ProjectionConfig) => ({
    body: projection.frontTransform,
    collar: projection.frontTransform,
    leftSleeve: projection.frontTransform,
    rightSleeve: projection.frontTransform,
    nearSleeve: projection.nearSide === "none" ? ("both" as const) : projection.nearSide,
    bodySide: projection.nearSide,
});

// Строит корпус: внешний path, горловину, швы, hem rib и armhole connectors.
// Connectors потом используются рукавами, чтобы посадка рукава зависела от корпуса.
const buildBodyGeometry = (state: SweaterEditorState) => {
    const m = state.derived.measurements;
    const isStraightBody = state.construction === "set-in";
    const isRaglan = state.construction === "raglan";
    const isDropShoulder = state.construction === "drop-shoulder";
    const isModifiedDrop = state.construction === "modified-drop";
    const halfNeck = (m.necklineWidth * PX_PER_CM) / 2;
    const halfShoulder = (m.shoulderWidth * PX_PER_CM) / 2;
    const halfChest = (m.bustHalf * PX_PER_CM) / 2;
    const hemAdjust = cm(SILHOUETTE_HEM_ADJUST_CM[state.silhouette]);
    const halfHem = (m.hemHalf * PX_PER_CM) / 2 + hemAdjust;
    const lengthFactor = SILHOUETTE_LENGTH_FACTOR[state.silhouette];
    const bodyLength = m.garmentLength * PX_PER_CM * lengthFactor;
    const armholeDepth = m.armholeDepth * PX_PER_CM;
    const shoulderMetric = sleeveOpeningWidthPx(state.sleeves.upperArmWidth);
    const neckDepth = m.necklineDepth * PX_PER_CM;
    const bottomY = BODY_TOP_Y + bodyLength;
    const waistY = BODY_TOP_Y + bodyLength * 0.6;

    const constructionOffsets = CONSTRUCTION_OFFSETS_CM[state.construction];
    const shoulderLineY = BODY_TOP_Y + cm(constructionOffsets.shoulderDrop);
    const underarmY = BODY_TOP_Y + armholeDepth + cm(constructionOffsets.underarmLift);

    const leftNeck = point(CENTER_X - halfNeck, BODY_TOP_Y + cm(BODY_OFFSET_CM.neckTopInset));
    const rightNeck = mirrorPoint(leftNeck, CENTER_X);
    let leftShoulder = point(
        isStraightBody
            ? CENTER_X - halfShoulder
            : CENTER_X - halfShoulder - cm(constructionOffsets.shoulderExtension),
        shoulderLineY,
    );
    let leftUnderarm = point(
        isStraightBody
            ? leftShoulder.x
            : CENTER_X - halfChest - (isDropShoulder ? cm(BODY_OFFSET_CM.dropShoulderChestBleed) : 0),
        underarmY,
    );

    if (isStraightBody) {
        const bodySideX = CENTER_X - halfChest;
        leftUnderarm = point(bodySideX, underarmY);
        leftShoulder = point(CENTER_X - halfShoulder, underarmY - shoulderMetric);
    }

    if (isRaglan) {
        const raglanTopDir = getBaseSleeveAxis("raglan", "left");
        const raglanNormal = getDownwardNormal(raglanTopDir);
        const raglanX = CENTER_X - halfChest;
        const sizeBaseShoulder = SIZE_BASES[state.sizePreset]?.shoulderWidth ?? state.body.shoulderWidth;
        const shoulderWidthDelta = state.body.shoulderWidth - sizeBaseShoulder;
        const shoulderYAdjustment = cm(clamp(shoulderWidthDelta * 0.42, -2.2, 2.8));
        const solvedUnderarm = solveOffsetLinePointAtX(leftNeck, raglanTopDir, raglanNormal, shoulderMetric, raglanX);
        leftUnderarm = point(raglanX, Math.max(underarmY + shoulderYAdjustment, solvedUnderarm.y + shoulderYAdjustment));
        // Shoulder width в реглане управляет точкой крепления шва: чем шире плечо,
        // тем дальше от центра горловины начинается регланный шов.
        // 0.62 × halfShoulder даёт заметный визуальный отклик при изменении параметра.
        // Math.max гарантирует, что точка крепления не окажется ВНУТРИ горловины.
        leftShoulder = point(CENTER_X - Math.max(halfNeck, halfShoulder * 0.62), leftNeck.y);
    }

    const rightShoulder = mirrorPoint(leftShoulder, CENTER_X);
    const rightUnderarm = mirrorPoint(leftUnderarm, CENTER_X);
    const leftChest = point(
        isStraightBody ? CENTER_X - halfChest : leftUnderarm.x,
        isStraightBody ? underarmY : leftUnderarm.y,
    );
    const rightChest = mirrorPoint(leftChest, CENTER_X);
    const waistInset = cm(SILHOUETTE_WAIST_INSET_CM[state.silhouette]);
    const sideReferenceHalf = isStraightBody ? halfChest * 0.54 + halfHem * 0.46 : Math.max(halfChest, halfHem);
    const leftWaist = point(
        isStraightBody ? CENTER_X - sideReferenceHalf + waistInset : CENTER_X - sideReferenceHalf + waistInset,
        waistY,
    );
    const rightWaist = mirrorPoint(leftWaist, CENTER_X);
    const leftHem = point(CENTER_X - halfHem, bottomY);
    const rightHem = mirrorPoint(leftHem, CENTER_X);
    const leftSideSegment: CubicSegment = {
        start: leftHem,
        cp1: isStraightBody
            ? point(leftHem.x, bottomY - bodyLength * 0.18)
            : point(leftHem.x, bottomY - bodyLength * 0.16),
        cp2: isStraightBody
            ? point(leftWaist.x, leftWaist.y + cm(BODY_OFFSET_CM.waistCurveLift))
            : point(leftWaist.x, leftWaist.y + cm(BODY_OFFSET_CM.waistCurveLift)),
        end: isStraightBody ? leftChest : leftUnderarm,
    };
    const rightSideSegment: CubicSegment = {
        start: isStraightBody ? rightChest : rightUnderarm,
        cp1: isStraightBody
            ? point(rightWaist.x, rightWaist.y + cm(BODY_OFFSET_CM.waistCurveLift))
            : point(rightWaist.x, rightWaist.y + cm(BODY_OFFSET_CM.waistCurveLift)),
        cp2: isStraightBody
            ? point(rightHem.x, bottomY - bodyLength * 0.18)
            : point(rightHem.x, bottomY - bodyLength * 0.16),
        end: rightHem,
    };

    const leftArmhole: ConnectorSegment =
        isStraightBody
            ? createLinearConnector("leftArmholeSegment", leftShoulder, leftUnderarm)
            : isRaglan
                ? createLinearConnector("leftArmholeSegment", leftShoulder, leftUnderarm)
                : isDropShoulder
                    ? createLinearConnector("leftArmholeSegment", leftShoulder, leftUnderarm)
                    : isModifiedDrop
                        ? {
                            key: "leftArmholeSegment",
                            start: point(leftShoulder.x, leftShoulder.y + cm(0.3)),
                            cp1: point(leftShoulder.x - cm(0.59), leftShoulder.y + cm(1.47)),
                            cp2: point(leftUnderarm.x + cm(0.15), leftUnderarm.y - cm(1.03)),
                            end: leftUnderarm,
                        }
                        : {
                            key: "leftArmholeSegment",
                            start: leftShoulder,
                            cp1: point(leftShoulder.x - cm(0.74), leftShoulder.y + cm(2.06)),
                            cp2: point(leftUnderarm.x + cm(1.03), leftUnderarm.y - cm(2.65)),
                            end: leftUnderarm,
                        };

    const rightArmhole: ConnectorSegment = {
        key: "rightArmholeSegment",
        start: mirrorPoint(leftArmhole.start, CENTER_X),
        cp1: mirrorPoint(leftArmhole.cp1, CENTER_X),
        cp2: mirrorPoint(leftArmhole.cp2, CENTER_X),
        end: mirrorPoint(leftArmhole.end, CENTER_X),
    };

    const leftShoulderToNeck =
        isStraightBody
            ? `L ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)}`
            : isRaglan
                ? `L ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)}`
                : isDropShoulder
                    ? `L ${leftShoulder.x.toFixed(1)} ${leftShoulder.y.toFixed(1)} C ${(leftShoulder.x + cm(0.59)).toFixed(1)} ${(leftShoulder.y - cm(0.59)).toFixed(1)} ${(leftNeck.x - cm(1.76)).toFixed(1)} ${(leftNeck.y + cm(0.15)).toFixed(1)} ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)}`
                    : isModifiedDrop
                        ? `L ${leftShoulder.x.toFixed(1)} ${leftShoulder.y.toFixed(1)} C ${(leftShoulder.x + cm(0.59)).toFixed(1)} ${(leftShoulder.y - cm(0.44)).toFixed(1)} ${(leftNeck.x - cm(1.47)).toFixed(1)} ${(leftNeck.y + cm(0.15)).toFixed(1)} ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)}`
                        : `C ${(leftShoulder.x + cm(1.18)).toFixed(1)} ${(leftShoulder.y - cm(0.29)).toFixed(1)} ${(leftNeck.x - cm(0.88)).toFixed(1)} ${(leftNeck.y + cm(0.29)).toFixed(1)} ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)}`;
    const rightNeckToShoulder =
        isStraightBody
            ? `L ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)}`
            : isRaglan
                ? `L ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)}`
                : isDropShoulder
                    ? `C ${(rightNeck.x + cm(1.76)).toFixed(1)} ${(rightNeck.y + cm(0.15)).toFixed(1)} ${(rightShoulder.x - cm(0.59)).toFixed(1)} ${(rightShoulder.y - cm(0.59)).toFixed(1)} ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)} L ${rightArmhole.start.x.toFixed(1)} ${rightArmhole.start.y.toFixed(1)}`
                    : isModifiedDrop
                        ? `C ${(rightNeck.x + cm(1.47)).toFixed(1)} ${(rightNeck.y + cm(0.15)).toFixed(1)} ${(rightShoulder.x - cm(0.59)).toFixed(1)} ${(rightShoulder.y - cm(0.44)).toFixed(1)} ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)} L ${rightArmhole.start.x.toFixed(1)} ${rightArmhole.start.y.toFixed(1)}`
                        : `C ${(rightNeck.x + cm(0.88)).toFixed(1)} ${(rightNeck.y + cm(0.29)).toFixed(1)} ${(rightShoulder.x - cm(1.18)).toFixed(1)} ${(rightShoulder.y - cm(0.29)).toFixed(1)} ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)}`;

    const roundNeckCurve = createRoundNeckCurve(leftNeck, rightNeck, neckDepth);
    const necklinePath =
        state.collarStyle === "v-neck"
            ? `M ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)} L ${CENTER_X.toFixed(1)} ${(leftNeck.y + neckDepth).toFixed(1)} L ${rightNeck.x.toFixed(1)} ${rightNeck.y.toFixed(1)}`
            : roundNeckCurve.path;

    const leftSideCurve = cubicSegmentToPath(leftSideSegment);
    const rightSideCurve = cubicSegmentToPath(rightSideSegment);

    const bodyPath = [
        `M ${leftHem.x.toFixed(1)} ${leftHem.y.toFixed(1)}`,
        leftSideCurve,
        ...(isStraightBody ? [`L ${leftUnderarm.x.toFixed(1)} ${leftUnderarm.y.toFixed(1)}`] : []),
        connectorToPath(leftArmhole, true),
        leftShoulderToNeck,
        state.collarStyle === "v-neck"
            ? `L ${CENTER_X.toFixed(1)} ${(leftNeck.y + neckDepth).toFixed(1)} L ${rightNeck.x.toFixed(1)} ${rightNeck.y.toFixed(1)}`
            : `${roundNeckCurve.path.replace(/^M [^C]+ /, "")}`,
        rightNeckToShoulder,
        connectorToPath(rightArmhole),
        ...(isStraightBody ? [`L ${rightChest.x.toFixed(1)} ${rightChest.y.toFixed(1)}`] : []),
        rightSideCurve,
        "Z",
    ].join(" ");

    const hemSegment: ConnectorSegment = {
        key: "hemSegment",
        start: leftHem,
        cp1: point(CENTER_X - halfHem * 0.5, bottomY),
        cp2: point(CENTER_X + halfHem * 0.5, bottomY),
        end: rightHem,
    };
    const necklineSegment: ConnectorSegment = {
        key: "necklineSegment",
        start: leftNeck,
        cp1: point(CENTER_X - halfNeck * 0.48, leftNeck.y + neckDepth * 0.84),
        cp2:
            state.collarStyle === "v-neck"
                ? point(CENTER_X, leftNeck.y + neckDepth)
                : point(CENTER_X + halfNeck * 0.48, rightNeck.y + neckDepth * 0.84),
        end: state.collarStyle === "v-neck" ? point(CENTER_X, leftNeck.y + neckDepth) : rightNeck,
    };

    const bodyBounds = mergeBounds([
        boundsFromPoints([leftHem, rightHem, leftUnderarm, rightUnderarm, leftChest, rightChest, leftNeck, rightNeck]),
        curveBounds(leftArmhole),
        curveBounds(rightArmhole),
    ]);
    const hemRibHeight = state.details.hemRib ? state.body.hemRibHeight * PX_PER_CM : 0;
    const hemRibPath = createRectPath(
        bodyBounds.minX - cm(BODY_OFFSET_CM.hemBleed),
        bottomY - hemRibHeight,
        bodyBounds.maxX - bodyBounds.minX + cm(BODY_OFFSET_CM.hemBleed) * 2,
        hemRibHeight + cm(BODY_OFFSET_CM.hemBleed),
    );

    // Outline stroke path: то же, что bodyPath, но БЕЗ armhole connector кривых.
    // Это исключает белый glow-обводку на линии проймы, устраняя видимый зазор
    // между рукавом и телом. Armhole connector заменён на M (move-to), что
    // разрывает штрих в этих участках.
    const bodyOutlineStrokePath = [
        // Подпуть 1: левый бок (подол → подмышка)
        `M ${leftHem.x.toFixed(1)} ${leftHem.y.toFixed(1)}`,
        leftSideCurve,
        ...(isStraightBody ? [`L ${leftUnderarm.x.toFixed(1)} ${leftUnderarm.y.toFixed(1)}`] : []),
        // ПРОПУСК: connectorToPath(leftArmhole, true)
        // Подпуть 2: плечи и горловина
        `M ${leftArmhole.start.x.toFixed(1)} ${leftArmhole.start.y.toFixed(1)}`,
        leftShoulderToNeck,
        state.collarStyle === "v-neck"
            ? `L ${CENTER_X.toFixed(1)} ${(leftNeck.y + neckDepth).toFixed(1)} L ${rightNeck.x.toFixed(1)} ${rightNeck.y.toFixed(1)}`
            : `${roundNeckCurve.path.replace(/^M [^C]+ /, "")}`,
        rightNeckToShoulder,
        // ПРОПУСК: connectorToPath(rightArmhole)
        // Подпуть 3: правый бок + подол
        `M ${rightArmhole.end.x.toFixed(1)} ${rightArmhole.end.y.toFixed(1)}`,
        ...(isStraightBody ? [`L ${rightChest.x.toFixed(1)} ${rightChest.y.toFixed(1)}`] : []),
        rightSideCurve,
        `L ${leftHem.x.toFixed(1)} ${leftHem.y.toFixed(1)}`,
    ].join(" ");

    const seamLeft =
        state.construction === "raglan"
            ? `M ${leftNeck.x.toFixed(1)} ${leftNeck.y.toFixed(1)} L ${leftShoulder.x.toFixed(1)} ${leftShoulder.y.toFixed(1)} ${connectorToPath(leftArmhole)}`
            : `M ${leftArmhole.start.x.toFixed(1)} ${leftArmhole.start.y.toFixed(1)} ${connectorToPath(leftArmhole)}`;
    const seamRight =
        state.construction === "raglan"
            ? `M ${rightNeck.x.toFixed(1)} ${rightNeck.y.toFixed(1)} L ${rightShoulder.x.toFixed(1)} ${rightShoulder.y.toFixed(1)} ${connectorToPath(rightArmhole)}`
            : `M ${rightArmhole.start.x.toFixed(1)} ${rightArmhole.start.y.toFixed(1)} ${connectorToPath(rightArmhole)}`;

    // Closed neckline shape: necklinePath ends at rightNeck; Z connects back to leftNeck.
    // Used to fill the neckline opening with body fabric depth in the front view.
    // Applies to crew neck (round opening) and v-neck (triangular opening) — both expose
    // the body interior in the front view.  Mock-neck / turtleneck have no visible opening.
    const necklineInteriorFrontPath =
        (state.collarStyle === "crew" || state.collarStyle === "v-neck")
            ? necklinePath + " Z"
            : undefined;

    return {
        body: {
            path: bodyPath,
            clipPath: bodyPath,
            outlineStrokePath: bodyOutlineStrokePath,
            bounds: bodyBounds,
            hemRibPath,
            necklinePath,
            necklineInteriorFrontPath,
            leftSeamPath: seamLeft,
            rightSeamPath: seamRight,
        },
        connectors: {
            necklineSegment,
            leftArmholeSegment: leftArmhole,
            rightArmholeSegment: rightArmhole,
            hemSegment,
        },
        helpers: {
            leftNeck,
            rightNeck,
            leftShoulder,
            rightShoulder,
            leftUnderarm,
            rightUnderarm,
            leftChest,
            rightChest,
            leftWaist,
            rightWaist,
            leftHem,
            rightHem,
            leftSideSegment,
            rightSideSegment,
            topY: BODY_TOP_Y,
            bottomY,
            neckDepth,
        },
    };
};

const buildSleeveGeometry = (
    state: SweaterEditorState,
    connector: ConnectorSegment,
    side: "left" | "right",
    projection: ProjectionConfig,
): SleeveGeometry => {
    const sleeveLength = state.sleeves.length * PX_PER_CM;
    const cuffWidth = sleeveOpeningWidthPx(state.sleeves.cuffWidth);
    const cuffDepth = state.details.cuffs ? state.sleeves.cuffHeight * PX_PER_CM : 0;
    const attachA = connector.start;
    const attachB = connector.end;
    const attachMid = midpoint(attachA, attachB);
    const attachDir = normalize(sub(attachB, attachA));

    let cuffTop: Point;
    let cuffBottom: Point;
    let axis: Point;
    let topGuide: Point[] = [attachA];
    let bottomGuide: Point[] = [attachB];

    if (state.construction === "set-in") {
        axis = point(side === "left" ? -1 : 1, 0);
        const cuffMid = add(attachMid, scale(axis, sleeveLength));
        cuffTop = add(cuffMid, scale(attachDir, -cuffWidth / 2));
        cuffBottom = add(cuffMid, scale(attachDir, cuffWidth / 2));
    } else if (state.construction === "raglan") {
        const topDir = getBaseSleeveAxis("raglan", side);
        const defaultAxis = topDir;
        const pointC = projectPointToLine(attachB, attachA, topDir);
        const shoulderDrop = distance(attachB, pointC);

        cuffTop = solveRaglanCuffTop(attachA, attachB, topDir, cuffWidth, sleeveLength);
        cuffBottom = point(cuffTop.x, cuffTop.y + cuffWidth);
        axis = normalize(sub(midpoint(cuffTop, cuffBottom), attachMid));
        topGuide = [
            attachA,
            pointC,
        ];
        bottomGuide = [
            attachB,
            lerpPoint(attachB, cuffBottom, clamp(0.42 + shoulderDrop / Math.max(sleeveLength, 1) * 0.18, 0.42, 0.62)),
        ];
        axis = dot(axis, defaultAxis) < 0 ? scale(axis, -1) : axis;
    } else {
        axis = getBaseSleeveAxis(state.construction, side);
        const cuffMid = add(attachMid, scale(axis, sleeveLength));

        cuffTop = add(cuffMid, scale(attachDir, -cuffWidth / 2));
        cuffBottom = add(cuffMid, scale(attachDir, cuffWidth / 2));
    }

    const cuffMid = midpoint(cuffTop, cuffBottom);
    axis = normalize(sub(cuffMid, attachMid));
    const topLine = [...topGuide.slice(1), cuffTop];
    const bottomLine = [cuffBottom, ...bottomGuide.slice(1).reverse(), attachB];
    const outlinePath = [
        `M ${attachA.x.toFixed(1)} ${attachA.y.toFixed(1)}`,
        ...topLine.map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
        ...bottomLine.map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
        connectorToPath(connector, true),
        "Z",
    ].join(" ");
    const outlineStrokePath = [
        `M ${attachA.x.toFixed(1)} ${attachA.y.toFixed(1)}`,
        ...topLine.map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
        `L ${cuffBottom.x.toFixed(1)} ${cuffBottom.y.toFixed(1)}`,
        ...(state.construction === "raglan"
            ? []
            : bottomGuide
                .slice(1)
                .reverse()
                .map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`)),
    ].join(" ");

    const cuffBackTop = add(cuffTop, scale(axis, -cuffDepth));
    const cuffBackBottom = add(cuffBottom, scale(axis, -cuffDepth));
    const cuffConnector: ConnectorSegment = {
        key: side === "left" ? "leftCuffSegment" : "rightCuffSegment",
        start: cuffTop,
        cp1: midpoint(cuffTop, cuffBottom),
        cp2: midpoint(cuffTop, cuffBottom),
        end: cuffBottom,
    };
    const canonicalBounds = mergeBounds([
        boundsFromPoints([attachA, ...topLine, ...bottomLine, cuffBackTop, cuffBackBottom]),
        curveBounds(cuffConnector),
    ]);

    const sleevePlaneDepth =
        projection.nearSide === "none"
            ? 0
            : projection.nearSide === side
                ? projection.sleeveDepth
                : projection.sleeveDepth * 0.42;
    const topPlaneDepth = sleevePlaneDepth * (projection.nearSide === side ? 0.24 : 0.12);
    const cuffPlaneDepth = sleevePlaneDepth;
    const underPlaneDepth = sleevePlaneDepth * (projection.nearSide === side ? 0.32 : 0.18);
    const projectChain = (points: Point[], startDepth: number, endDepth: number) =>
        points.map((item, index) =>
            projectPoint(
                item,
                projection,
                points.length === 1 ? endDepth : startDepth + ((endDepth - startDepth) * index) / (points.length - 1),
            ),
        );
    const frontTopChain = [projectPoint(attachA, projection), ...topLine.map((item) => projectPoint(item, projection))];
    const backTopChain = projectChain([attachA, ...topLine], topPlaneDepth, cuffPlaneDepth);
    const frontBottomChain = [projectPoint(attachB, projection), ...bottomLine.slice(0, -1).reverse().map((item) => projectPoint(item, projection))];
    const backBottomChain = projectChain([attachB, ...bottomLine.slice(0, -1).reverse()], underPlaneDepth, cuffPlaneDepth);
    const sidePlanePath =
        sleevePlaneDepth <= 0
            ? undefined
            : [
                `M ${frontTopChain[0].x.toFixed(1)} ${frontTopChain[0].y.toFixed(1)}`,
                ...frontTopChain.slice(1).map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
                ...[...backTopChain].reverse().map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
                "Z",
            ].join(" ");
    const sidePlaneBounds =
        sleevePlaneDepth <= 0 ? undefined : boundsFromPoints([...frontTopChain, ...backTopChain]);
    const endPlanePath =
        sleevePlaneDepth <= 0
            ? undefined
            : [
                `M ${projectPoint(cuffTop, projection).x.toFixed(1)} ${projectPoint(cuffTop, projection).y.toFixed(1)}`,
                `L ${projectPoint(cuffBottom, projection).x.toFixed(1)} ${projectPoint(cuffBottom, projection).y.toFixed(1)}`,
                `L ${projectPoint(cuffBottom, projection, cuffPlaneDepth).x.toFixed(1)} ${projectPoint(cuffBottom, projection, cuffPlaneDepth).y.toFixed(1)}`,
                `L ${projectPoint(cuffTop, projection, cuffPlaneDepth).x.toFixed(1)} ${projectPoint(cuffTop, projection, cuffPlaneDepth).y.toFixed(1)}`,
                "Z",
            ].join(" ");
    const endPlaneBounds =
        sleevePlaneDepth <= 0
            ? undefined
            : boundsFromPoints([
                projectPoint(cuffTop, projection),
                projectPoint(cuffBottom, projection),
                projectPoint(cuffBottom, projection, cuffPlaneDepth),
                projectPoint(cuffTop, projection, cuffPlaneDepth),
            ]);
    const underPlanePath =
        sleevePlaneDepth <= 0
            ? undefined
            : [
                `M ${frontBottomChain[0].x.toFixed(1)} ${frontBottomChain[0].y.toFixed(1)}`,
                ...frontBottomChain.slice(1).map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
                ...[...backBottomChain].reverse().map((item) => `L ${item.x.toFixed(1)} ${item.y.toFixed(1)}`),
                "Z",
            ].join(" ");
    const underPlaneBounds =
        sleevePlaneDepth <= 0 ? undefined : boundsFromPoints([...frontBottomChain, ...backBottomChain]);
    const cuffInteriorPath =
        sleevePlaneDepth <= 0 || cuffDepth <= 0
            ? undefined
            : (() => {
                const innerOffset = cuffDepth * 0.42;
                const innerFrontTop = add(projectPoint(cuffTop, projection), scale(axis, -innerOffset));
                const innerFrontBottom = add(projectPoint(cuffBottom, projection), scale(axis, -innerOffset));
                const innerBackBottom = add(projectPoint(cuffBottom, projection, cuffPlaneDepth), scale(axis, -innerOffset));
                const innerBackTop = add(projectPoint(cuffTop, projection, cuffPlaneDepth), scale(axis, -innerOffset));
                return [
                    `M ${innerFrontTop.x.toFixed(1)} ${innerFrontTop.y.toFixed(1)}`,
                    `L ${innerFrontBottom.x.toFixed(1)} ${innerFrontBottom.y.toFixed(1)}`,
                    `L ${innerBackBottom.x.toFixed(1)} ${innerBackBottom.y.toFixed(1)}`,
                    `L ${innerBackTop.x.toFixed(1)} ${innerBackTop.y.toFixed(1)}`,
                    "Z",
                ].join(" ");
            })();
    const cuffInteriorBounds =
        sleevePlaneDepth <= 0 || cuffDepth <= 0
            ? undefined
            : boundsFromPoints([
                add(projectPoint(cuffTop, projection), scale(axis, -(cuffDepth * 0.42))),
                add(projectPoint(cuffBottom, projection), scale(axis, -(cuffDepth * 0.42))),
                add(projectPoint(cuffBottom, projection, cuffPlaneDepth), scale(axis, -(cuffDepth * 0.42))),
                add(projectPoint(cuffTop, projection, cuffPlaneDepth), scale(axis, -(cuffDepth * 0.42))),
            ]);
    const axisAngleDeg = Math.atan2(axis.y, axis.x) * (180 / Math.PI);

    return {
        outlinePath,
        outlineStrokePath,
        cuffPath: [
            `M ${cuffTop.x.toFixed(1)} ${cuffTop.y.toFixed(1)}`,
            `L ${cuffBottom.x.toFixed(1)} ${cuffBottom.y.toFixed(1)}`,
            `L ${cuffBackBottom.x.toFixed(1)} ${cuffBackBottom.y.toFixed(1)}`,
            `L ${cuffBackTop.x.toFixed(1)} ${cuffBackTop.y.toFixed(1)}`,
            "Z",
        ].join(" "),
        bounds: canonicalBounds,
        connector: cuffConnector,
        sidePlanePath,
        sidePlaneBounds,
        endPlanePath,
        endPlaneBounds,
        underPlanePath,
        underPlaneBounds,
        cuffInteriorPath,
        cuffInteriorBounds,
        axisAngleDeg,
    };
};

// Строит воротник под выбранный collarStyle. Для crew/mock/turtleneck создаётся
// band surface и внутренняя видимая грань, для v-neck — отдельная V-форма.
const buildCollarGeometry = (
    state: SweaterEditorState,
    body: ReturnType<typeof buildBodyGeometry>,
    projection: ProjectionConfig,
): ShapeGeometry & { trimPath: string } & CollarSurfaces => {
    const { leftNeck, rightNeck, topY, neckDepth } = body.helpers;
    const collarWidth = state.collar.necklineWidth * PX_PER_CM + state.collar.collarFit * PX_PER_CM;
    const halfCollarWidth = collarWidth / 2;
    const trimHeight =
        state.collarStyle === "crew" || state.collarStyle === "v-neck"
            ? cm(state.collar.neckTrimHeight)
            : cm(state.collar.ribHeight);
    const bandHeight = Math.max(trimHeight * 0.92, cm(1.36));
    const collarHeight = cm(state.collar.collarHeight);
    const baseY = leftNeck.y;

    if (state.collarStyle === "v-neck") {
        const vPoint = point(CENTER_X, leftNeck.y + neckDepth + cm(0.29));
        const leftOuter = point(CENTER_X - halfCollarWidth, baseY);
        const rightOuter = point(CENTER_X + halfCollarWidth, baseY);
        const trimInset = Math.max(trimHeight * 0.86, cm(0.58));
        const leftInner = point(leftOuter.x + trimInset, leftOuter.y + trimInset * 0.25);
        const rightInner = mirrorPoint(leftInner, CENTER_X);
        const vInner = point(CENTER_X, vPoint.y - trimInset * 0.82);
        const path = `M ${leftOuter.x.toFixed(1)} ${leftOuter.y.toFixed(1)} L ${vPoint.x.toFixed(1)} ${vPoint.y.toFixed(1)} L ${rightOuter.x.toFixed(1)} ${rightOuter.y.toFixed(1)}`;
        const bandSurfacePath = [
            `M ${leftOuter.x.toFixed(1)} ${leftOuter.y.toFixed(1)}`,
            `L ${vPoint.x.toFixed(1)} ${vPoint.y.toFixed(1)}`,
            `L ${rightOuter.x.toFixed(1)} ${rightOuter.y.toFixed(1)}`,
            `L ${rightInner.x.toFixed(1)} ${rightInner.y.toFixed(1)}`,
            `L ${vInner.x.toFixed(1)} ${vInner.y.toFixed(1)}`,
            `L ${leftInner.x.toFixed(1)} ${leftInner.y.toFixed(1)}`,
            "Z",
        ].join(" ");
        const innerEdgePath = `M ${leftInner.x.toFixed(1)} ${leftInner.y.toFixed(1)} L ${vInner.x.toFixed(1)} ${vInner.y.toFixed(1)} L ${rightInner.x.toFixed(1)} ${rightInner.y.toFixed(1)}`;
        const interiorBackMid = point(CENTER_X, vInner.y + trimInset * 0.68);
        const interiorPath =
            projection.nearSide === "none"
                ? undefined
                : [
                    `M ${projectPoint(leftInner, projection).x.toFixed(1)} ${projectPoint(leftInner, projection).y.toFixed(1)}`,
                    `L ${projectPoint(vInner, projection).x.toFixed(1)} ${projectPoint(vInner, projection).y.toFixed(1)}`,
                    `L ${projectPoint(rightInner, projection).x.toFixed(1)} ${projectPoint(rightInner, projection).y.toFixed(1)}`,
                    `L ${projectPoint(rightInner, projection, projection.collarDepth).x.toFixed(1)} ${projectPoint(rightInner, projection, projection.collarDepth).y.toFixed(1)}`,
                    `Q ${projectPoint(interiorBackMid, projection, projection.collarDepth).x.toFixed(1)} ${projectPoint(interiorBackMid, projection, projection.collarDepth).y.toFixed(1)} ${projectPoint(leftInner, projection, projection.collarDepth).x.toFixed(1)} ${projectPoint(leftInner, projection, projection.collarDepth).y.toFixed(1)}`,
                    "Z",
                ].join(" ");
        const interiorBounds = interiorPath
            ? boundsFromPoints([
                projectPoint(leftInner, projection),
                projectPoint(rightInner, projection),
                projectPoint(vInner, projection),
                projectPoint(leftInner, projection, projection.collarDepth),
                projectPoint(rightInner, projection, projection.collarDepth),
                projectPoint(interiorBackMid, projection, projection.collarDepth),
            ])
            : undefined;
        return {
            path,
            trimPath: path,
            bandSurfacePath,
            bandSurfaceBounds: boundsFromPoints([leftOuter, rightOuter, vPoint, leftInner, rightInner, vInner]),
            innerEdgePath,
            interiorPath,
            interiorBounds,
            bounds: boundsFromPoints([leftOuter, rightOuter, vPoint]),
        };
    }

    const attachmentDepth =
        state.collarStyle === "crew"
            ? cm(Math.min(Math.max(state.derived.measurements.necklineDepth * 0.08, 0.37), 0.74))
            : cm(Math.min(Math.max(state.derived.measurements.necklineDepth * 0.12, 0.59), 1.32));
    const leftBase = point(leftNeck.x - cm(0.22), leftNeck.y + attachmentDepth * 0.15);
    const rightBase = point(rightNeck.x + cm(0.22), rightNeck.y + attachmentDepth * 0.15);
    const lowerCurve = createRoundNeckCurve(leftBase, rightBase, neckDepth + attachmentDepth);
    const lowerEdgeReverse = lowerCurve.reversePath;

    const buildInteriorPath = (outerLeft: Point, outerRight: Point, outerMid: Point): string | undefined => {
        if (projection.nearSide === "none") return undefined;
        const depth = projection.collarDepth;
        const backOuterLeft = projectPoint(outerLeft, projection, depth);
        const backOuterRight = projectPoint(outerRight, projection, depth);
        const backOuterMid = projectPoint(outerMid, projection, depth);
        const frontOuterLeft = projectPoint(outerLeft, projection);
        const frontOuterRight = projectPoint(outerRight, projection);
        const frontOuterMid = projectPoint(outerMid, projection);
        const nearIsLeft = projection.nearSide === "left";
        const nearFront = nearIsLeft ? frontOuterLeft : frontOuterRight;
        const farFront = nearIsLeft ? frontOuterRight : frontOuterLeft;
        const nearBack = nearIsLeft ? backOuterLeft : backOuterRight;
        const farBack = nearIsLeft ? backOuterRight : backOuterLeft;
        return [
            `M ${nearFront.x.toFixed(1)} ${nearFront.y.toFixed(1)}`,
            `Q ${frontOuterMid.x.toFixed(1)} ${(frontOuterMid.y + cm(0.88)).toFixed(1)} ${farFront.x.toFixed(1)} ${farFront.y.toFixed(1)}`,
            `L ${farBack.x.toFixed(1)} ${farBack.y.toFixed(1)}`,
            `Q ${backOuterMid.x.toFixed(1)} ${backOuterMid.y.toFixed(1)} ${nearBack.x.toFixed(1)} ${nearBack.y.toFixed(1)}`,
            "Z",
        ].join(" ");
    };

    if (state.collarStyle === "crew") {
        const topInset = Math.max(Math.min(bandHeight * 0.32, cm(0.96)), cm(0.42));
        const topLeft = point(leftNeck.x - topInset * 0.18, leftNeck.y - topInset * 0.42);
        const topRight = mirrorPoint(topLeft, CENTER_X);
        const lowerCrewCurve = createRoundNeckCurve(
            point(leftNeck.x + topInset * 0.92, leftNeck.y + attachmentDepth * 0.08),
            point(rightNeck.x - topInset * 0.92, rightNeck.y + attachmentDepth * 0.08),
            neckDepth + attachmentDepth * 0.82,
        );
        const path = [
            `M ${topLeft.x.toFixed(1)} ${topLeft.y.toFixed(1)}`,
            `L ${topRight.x.toFixed(1)} ${topRight.y.toFixed(1)}`,
            `L ${lowerCrewCurve.end.x.toFixed(1)} ${lowerCrewCurve.end.y.toFixed(1)}`,
            lowerCrewCurve.reversePath,
            `L ${topLeft.x.toFixed(1)} ${topLeft.y.toFixed(1)}`,
            "Z",
        ].join(" ");
        const innerEdgePath = [
            `M ${lowerCrewCurve.start.x.toFixed(1)} ${lowerCrewCurve.start.y.toFixed(1)}`,
            cubicTo(lowerCrewCurve.leftCp1, lowerCrewCurve.leftCp2, lowerCrewCurve.mid),
            cubicTo(lowerCrewCurve.rightCp1, lowerCrewCurve.rightCp2, lowerCrewCurve.end),
        ].join(" ");
        const interiorPath = buildInteriorPath(topLeft, topRight, point(CENTER_X, topLeft.y));
        const bandSurfacePath = path;
        return {
            path,
            trimPath: path,
            bounds: boundsFromPoints([topLeft, topRight, ...lowerCrewCurve.points]),
            bandSurfacePath,
            bandSurfaceBounds: boundsFromPoints([topLeft, topRight, ...lowerCrewCurve.points]),
            innerEdgePath,
            interiorPath,
            interiorBounds: interiorPath
                ? boundsFromPoints([
                    projectPoint(topLeft, projection),
                    projectPoint(topRight, projection),
                    projectPoint(topLeft, projection, projection.collarDepth),
                    projectPoint(topRight, projection, projection.collarDepth),
                ])
                : undefined,
        };
    }

    const outerLeft = point(
        CENTER_X - halfCollarWidth - cm(1.47),
        topY - collarHeight * (state.collarStyle === "turtleneck" ? 0.95 : 0.62),
    );
    const outerRight = mirrorPoint(outerLeft, CENTER_X);
    const topLeft = point(CENTER_X - halfCollarWidth * 0.84, outerLeft.y);
    const topRight = mirrorPoint(topLeft, CENTER_X);
    const rightSideEnd = point(rightBase.x, rightBase.y);
    const path = [
        `M ${leftBase.x.toFixed(1)} ${leftBase.y.toFixed(1)}`,
        cubicTo(
            point(leftBase.x - cm(0.29), leftBase.y - collarHeight * 0.28),
            point(topLeft.x + cm(1.47), topLeft.y + collarHeight * 0.24),
            topLeft,
        ),
        `L ${topRight.x.toFixed(1)} ${topRight.y.toFixed(1)}`,
        cubicTo(
            point(topRight.x - cm(1.47), topRight.y + collarHeight * 0.24),
            point(rightBase.x + cm(0.29), rightBase.y - collarHeight * 0.28),
            rightSideEnd,
        ),
        lowerEdgeReverse,
        "Z",
    ].join(" ");

    const innerEdgePath = [
        `M ${leftBase.x.toFixed(1)} ${leftBase.y.toFixed(1)}`,
        cubicTo(lowerCurve.leftCp1, lowerCurve.leftCp2, lowerCurve.mid),
        cubicTo(lowerCurve.rightCp1, lowerCurve.rightCp2, lowerCurve.end),
    ].join(" ");

    const interiorPath = buildInteriorPath(topLeft, topRight, point(CENTER_X, topLeft.y));

    return {
        path,
        trimPath: path,
        bounds: boundsFromPoints([
            outerLeft,
            outerRight,
            topLeft,
            topRight,
            ...lowerCurve.points,
        ]),
        bandSurfacePath: path,
        bandSurfaceBounds: boundsFromPoints([outerLeft, outerRight, topLeft, topRight, ...lowerCurve.points]),
        innerEdgePath,
        interiorPath,
        interiorBounds: interiorPath
            ? boundsFromPoints([
                projectPoint(topLeft, projection),
                projectPoint(topRight, projection),
                projectPoint(topLeft, projection, projection.collarDepth),
                projectPoint(topRight, projection, projection.collarDepth),
            ])
            : undefined,
    };
};

// Декоративные детали живут поверх корпуса и используют его bounds, поэтому
// карманы/accent panel масштабируются вместе с итоговым размером тела.
const buildDetailGeometry = (state: SweaterEditorState, body: ReturnType<typeof buildBodyGeometry>) => {
    const pockets: ShapeGeometry[] = [];
    const accentPanels: ShapeGeometry[] = [];
    const width = body.body.bounds.maxX - body.body.bounds.minX;
    const height = body.body.bounds.maxY - body.body.bounds.minY;

    if (state.details.pockets) {
        const pocketWidth = Math.min(cm(state.details.pocketWidth), width * 0.22);
        const pocketHeight = Math.min(cm(state.details.pocketHeight), height * 0.18);
        const pocketY = body.body.bounds.minY + height * 0.6;
        const leftX = CENTER_X - width * 0.32;
        const rightX = CENTER_X + width * 0.15;
        const pocketRadius = Math.min(pocketWidth, pocketHeight) * 0.16;
        pockets.push(
            {
                path: createRoundedRectPath(leftX, pocketY, pocketWidth, pocketHeight, pocketRadius),
                bounds: boundsFromPoints([point(leftX, pocketY), point(leftX + pocketWidth, pocketY + pocketHeight)]),
            },
            {
                path: createRoundedRectPath(rightX, pocketY, pocketWidth, pocketHeight, pocketRadius),
                bounds: boundsFromPoints([point(rightX, pocketY), point(rightX + pocketWidth, pocketY + pocketHeight)]),
            },
        );
    }

    if (state.details.accentPanel) {
        const panelWidth = Math.min(cm(state.details.accentPanelWidth), width * 0.54);
        const panelHeight = Math.min(cm(state.details.accentPanelHeight), height * 0.24);
        const panelY = body.body.bounds.minY + height * 0.18;
        const panelRadius = Math.min(panelWidth, panelHeight) * 0.14;
        accentPanels.push({
            path: createRoundedRectPath(CENTER_X - panelWidth / 2, panelY, panelWidth, panelHeight, panelRadius),
            bounds: boundsFromPoints([
                point(CENTER_X - panelWidth / 2, panelY),
                point(CENTER_X + panelWidth / 2, panelY + panelHeight),
            ]),
        });
    }

    return { pockets, accentPanels };
};

// Дополнительные SVG depth-planes для fallback 3/4: бок корпуса, плечо,
// контактная тень проймы и тень под воротником.
const buildBodyVolumePlanes = (
    body: ReturnType<typeof buildBodyGeometry>,
    projection: ProjectionConfig,
): {
    sidePath?: string;
    sideBounds?: Bounds;
    shoulderPath?: string;
    shoulderBounds?: Bounds;
} & BodyVolumeExtras => {
    if (projection.nearSide === "none") {
        return {};
    }

    const nearSide = projection.nearSide;
    const shoulder = nearSide === "left" ? body.helpers.leftShoulder : body.helpers.rightShoulder;
    const neck = nearSide === "left" ? body.helpers.leftNeck : body.helpers.rightNeck;
    const farShoulder = nearSide === "left" ? body.helpers.rightShoulder : body.helpers.leftShoulder;
    const farNeck = nearSide === "left" ? body.helpers.rightNeck : body.helpers.leftNeck;
    const underarm = nearSide === "left" ? body.helpers.leftUnderarm : body.helpers.rightUnderarm;
    const hem = nearSide === "left" ? body.helpers.leftHem : body.helpers.rightHem;
    const waist = nearSide === "left" ? body.helpers.leftWaist : body.helpers.rightWaist;
    const armhole = nearSide === "left" ? body.connectors.leftArmholeSegment : body.connectors.rightArmholeSegment;
    const sideSegment = nearSide === "left" ? body.helpers.leftSideSegment : body.helpers.rightSideSegment;
    const shoulderDepth = projection.bodyDepth * 0.82;
    const underarmDepth = projection.bodyDepth * 0.56;
    const waistDepth = projection.bodyDepth * 0.7;
    const hemDepth = projection.bodyDepth * 0.48;
    const rollDepth = projection.bodyDepth * 0.32;

    const frontShoulder = projectPoint(shoulder, projection);
    const frontNeck = projectPoint(neck, projection);
    const backShoulder = projectPoint(shoulder, projection, shoulderDepth);
    const backNeck = projectPoint(neck, projection, projection.collarDepth * 0.82);
    const frontHem = projectPoint(hem, projection);
    const backHem = projectPoint(hem, projection, hemDepth);

    const frontArmhole = projectConnector(armhole, projection);
    const backArmhole = projectConnectorWithDepth(armhole, projection, shoulderDepth, underarmDepth);
    const frontSideCurve = projectCubicSegment(sideSegment, projection);
    const backSideCurve = projectCubicSegmentWithDepth(sideSegment, projection, hemDepth, underarmDepth);
    const frontSidePath = nearSide === "left" ? cubicSegmentToPath(frontSideCurve, true) : cubicSegmentToPath(frontSideCurve);
    const backSidePath = nearSide === "left" ? cubicSegmentToPath(backSideCurve) : cubicSegmentToPath(backSideCurve, true);

    const shoulderMidFront = point(
        (frontShoulder.x + frontNeck.x) / 2,
        (frontShoulder.y + frontNeck.y) / 2 - cm(0.44),
    );
    const shoulderMidBack = point(
        (backShoulder.x + backNeck.x) / 2,
        (backShoulder.y + backNeck.y) / 2 - cm(0.29),
    );

    const shoulderPath = [
        `M ${frontShoulder.x.toFixed(1)} ${frontShoulder.y.toFixed(1)}`,
        `Q ${shoulderMidFront.x.toFixed(1)} ${shoulderMidFront.y.toFixed(1)} ${frontNeck.x.toFixed(1)} ${frontNeck.y.toFixed(1)}`,
        `L ${backNeck.x.toFixed(1)} ${backNeck.y.toFixed(1)}`,
        `Q ${shoulderMidBack.x.toFixed(1)} ${shoulderMidBack.y.toFixed(1)} ${backShoulder.x.toFixed(1)} ${backShoulder.y.toFixed(1)}`,
        "Z",
    ].join(" ");

    const sidePath = [
        `M ${frontShoulder.x.toFixed(1)} ${frontShoulder.y.toFixed(1)}`,
        frontArmhole.start.x !== frontShoulder.x || frontArmhole.start.y !== frontShoulder.y
            ? `L ${frontArmhole.start.x.toFixed(1)} ${frontArmhole.start.y.toFixed(1)}`
            : "",
        connectorToPath(frontArmhole),
        frontSidePath,
        `L ${backHem.x.toFixed(1)} ${backHem.y.toFixed(1)}`,
        backSidePath,
        connectorToPath(backArmhole, true),
        `L ${backShoulder.x.toFixed(1)} ${backShoulder.y.toFixed(1)}`,
        "Z",
    ]
        .filter(Boolean)
        .join(" ");

    const armholeShadowInset = cm(1.18);
    const armholeDir = nearSide === "left" ? 1 : -1;
    const inset = (p: Point, dx: number, dy: number) => point(p.x + dx * armholeDir, p.y + dy);
    const armholeShadowPath = [
        `M ${inset(frontArmhole.start, armholeShadowInset * 0.35, cm(0.15)).x.toFixed(1)} ${inset(frontArmhole.start, armholeShadowInset * 0.35, cm(0.15)).y.toFixed(1)}`,
        `Q ${inset(frontArmhole.cp1, armholeShadowInset, cm(0.44)).x.toFixed(1)} ${inset(frontArmhole.cp1, armholeShadowInset, cm(0.44)).y.toFixed(1)} ${inset(frontArmhole.cp2, armholeShadowInset, cm(0.44)).x.toFixed(1)} ${inset(frontArmhole.cp2, armholeShadowInset, cm(0.44)).y.toFixed(1)}`,
        `T ${inset(frontArmhole.end, armholeShadowInset * 0.35, -cm(0.15)).x.toFixed(1)} ${inset(frontArmhole.end, armholeShadowInset * 0.35, -cm(0.15)).y.toFixed(1)}`,
        `L ${frontArmhole.end.x.toFixed(1)} ${frontArmhole.end.y.toFixed(1)}`,
        connectorToPath(frontArmhole, true),
        "Z",
    ].join(" ");
    const armholeShadowBounds = mergeBounds([
        curveBounds(frontArmhole),
        boundsFromPoints([
            inset(frontArmhole.start, armholeShadowInset, 0),
            inset(frontArmhole.cp1, armholeShadowInset, cm(0.44)),
            inset(frontArmhole.cp2, armholeShadowInset, cm(0.44)),
            inset(frontArmhole.end, armholeShadowInset, 0),
        ]),
    ]);

    const underCollarInset = cm(0.88);
    const frontFarNeck = projectPoint(farNeck, projection);
    const frontFarShoulder = projectPoint(farShoulder, projection);
    const underCollarShadowPath = [
        `M ${(frontNeck.x + underCollarInset * armholeDir).toFixed(1)} ${(frontNeck.y + underCollarInset * 0.4).toFixed(1)}`,
        `Q ${CENTER_X.toFixed(1)} ${(frontNeck.y + underCollarInset * 1.4).toFixed(1)} ${(frontFarNeck.x - underCollarInset * armholeDir).toFixed(1)} ${(frontFarNeck.y + underCollarInset * 0.4).toFixed(1)}`,
        `Q ${((frontFarNeck.x + frontFarShoulder.x) / 2).toFixed(1)} ${((frontFarNeck.y + frontFarShoulder.y) / 2 + cm(0.5)).toFixed(1)} ${((frontFarShoulder.x + frontFarNeck.x) / 2 - cm(0.59) * armholeDir).toFixed(1)} ${(frontFarNeck.y + cm(0.15)).toFixed(1)}`,
        `Q ${CENTER_X.toFixed(1)} ${(frontNeck.y + cm(0.1)).toFixed(1)} ${((frontShoulder.x + frontNeck.x) / 2 + cm(0.59) * armholeDir).toFixed(1)} ${(frontNeck.y + cm(0.15)).toFixed(1)}`,
        "Z",
    ].join(" ");
    const underCollarShadowBounds = boundsFromPoints([
        frontNeck,
        frontFarNeck,
        frontShoulder,
        frontFarShoulder,
        point(CENTER_X, frontNeck.y + underCollarInset * 1.4),
    ]);

    const frontShoulderInset = point(frontShoulder.x, frontShoulder.y + cm(0.29));
    const backShoulderInset = point(backShoulder.x, backShoulder.y + cm(0.29));
    const frontNeckInset = point(frontNeck.x, frontNeck.y + cm(0.15));
    const backNeckInset = point(backNeck.x, backNeck.y + cm(0.15));
    const shoulderRollTopFront = point(
        (frontShoulderInset.x + frontNeckInset.x) / 2,
        (frontShoulderInset.y + frontNeckInset.y) / 2 - rollDepth * 0.5,
    );
    const shoulderRollTopBack = point(
        (backShoulderInset.x + backNeckInset.x) / 2,
        (backShoulderInset.y + backNeckInset.y) / 2 - rollDepth * 0.42,
    );
    const shoulderRollPath = [
        `M ${frontShoulderInset.x.toFixed(1)} ${frontShoulderInset.y.toFixed(1)}`,
        `Q ${shoulderRollTopFront.x.toFixed(1)} ${shoulderRollTopFront.y.toFixed(1)} ${frontNeckInset.x.toFixed(1)} ${frontNeckInset.y.toFixed(1)}`,
        `L ${backNeckInset.x.toFixed(1)} ${backNeckInset.y.toFixed(1)}`,
        `Q ${shoulderRollTopBack.x.toFixed(1)} ${shoulderRollTopBack.y.toFixed(1)} ${backShoulderInset.x.toFixed(1)} ${backShoulderInset.y.toFixed(1)}`,
        "Z",
    ].join(" ");
    const shoulderRollBounds = boundsFromPoints([
        frontShoulderInset,
        frontNeckInset,
        backNeckInset,
        backShoulderInset,
        shoulderRollTopFront,
        shoulderRollTopBack,
    ]);

    return {
        sidePath,
        sideBounds: mergeBounds([
            curveBounds(frontArmhole),
            cubicBounds(frontSideCurve),
            curveBounds(backArmhole),
            cubicBounds(backSideCurve),
            boundsFromPoints([
                frontShoulder,
                frontHem,
                backShoulder,
                backHem,
                projectPoint(underarm, projection),
                projectPoint(waist, projection),
                projectPoint(underarm, projection, underarmDepth),
                projectPoint(waist, projection, waistDepth),
            ]),
        ]),
        shoulderPath,
        shoulderBounds: boundsFromPoints([frontShoulder, frontNeck, backNeck, backShoulder]),
        armholeShadowPath,
        armholeShadowBounds,
        underCollarShadowPath,
        underCollarShadowBounds,
        shoulderRollPath,
        shoulderRollBounds,
    };
};

// Главная точка сборки SVG-геометрии. Возвращает уже готовый SweaterGeometry,
// который SweaterCanvas может рисовать без знания формул мерок.
export const buildSweaterGeometry = (state: SweaterEditorState, view: SweaterView = state.view): SweaterGeometry => {
    const projection = getProjectionConfig(state, view);
    const body = buildBodyGeometry(state);
    const leftSleeve = buildSleeveGeometry(state, body.connectors.leftArmholeSegment, "left", projection);
    const rightSleeve = buildSleeveGeometry(state, body.connectors.rightArmholeSegment, "right", projection);
    const collar = buildCollarGeometry(state, body, projection);
    const details = buildDetailGeometry(state, body);
    const volumePlanes = buildBodyVolumePlanes(body, projection);
    const viewTransforms = getViewTransforms(projection);
    const connectors = {
        ...body.connectors,
        leftCuffSegment: leftSleeve.connector,
        rightCuffSegment: rightSleeve.connector,
    };
    const bounds = mergeBounds([
        body.body.bounds,
        leftSleeve.bounds,
        rightSleeve.bounds,
        collar.bounds,
        ...(volumePlanes.sideBounds ? [volumePlanes.sideBounds] : []),
        ...(volumePlanes.shoulderBounds ? [volumePlanes.shoulderBounds] : []),
        ...(leftSleeve.sidePlaneBounds ? [leftSleeve.sidePlaneBounds] : []),
        ...(rightSleeve.sidePlaneBounds ? [rightSleeve.sidePlaneBounds] : []),
        ...details.pockets.map((item) => item.bounds),
        ...details.accentPanels.map((item) => item.bounds),
    ]);

    return {
        viewport: {
            width: VIEWPORT_WIDTH,
            height: VIEWPORT_HEIGHT,
            centerX: CENTER_X,
            centerY: VIEWPORT_HEIGHT / 2,
        },
        bounds,
        body: {
            ...body.body,
            sidePlanePath: volumePlanes.sidePath,
            sidePlaneBounds: volumePlanes.sideBounds,
            shoulderPlanePath: volumePlanes.shoulderPath,
            shoulderPlaneBounds: volumePlanes.shoulderBounds,
            armholeShadowPath: volumePlanes.armholeShadowPath,
            armholeShadowBounds: volumePlanes.armholeShadowBounds,
            underCollarShadowPath: volumePlanes.underCollarShadowPath,
            underCollarShadowBounds: volumePlanes.underCollarShadowBounds,
            shoulderRollPath: volumePlanes.shoulderRollPath,
            shoulderRollBounds: volumePlanes.shoulderRollBounds,
        },
        collar,
        sleeves: {
            left: leftSleeve,
            right: rightSleeve,
        },
        details,
        connectors,
        viewTransforms,
        measurements: state.derived.measurements,
    };
};
