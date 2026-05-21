import { describe, expect, it } from "vitest";
import { createInitialState, sanitizeState } from "../model/calculations";
import { PX_PER_CM, buildSweaterGeometry } from "./buildSweaterGeometry";
import type { SweaterEditorState } from "../model/types";

const getFrontGeometry = (mutate?: (state: SweaterEditorState) => void) => {
  const state = createInitialState("M", "template");
  state.view = "front";
  state.construction = "set-in";
  mutate?.(state);
  return buildSweaterGeometry(sanitizeState(state), "front");
};

const getBodyCommands = (path: string) => path.match(/[A-Z][^A-Z]*/g) ?? [];
const pointDistance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("buildSweaterGeometry", () => {
  it("splits set-in body measurements across distinct geometric segments", () => {
    const base = getFrontGeometry();
    const chest = getFrontGeometry((state) => {
      state.body.chestWidth += 6;
    });
    const hem = getFrontGeometry((state) => {
      state.body.hemWidth += 6;
    });
    const armhole = getFrontGeometry((state) => {
      state.body.armholeDepth += 6;
    });

    const baseCommands = getBodyCommands(base.body.path);
    const chestCommands = getBodyCommands(chest.body.path);
    const hemCommands = getBodyCommands(hem.body.path);
    const armholeCommands = getBodyCommands(armhole.body.path);

    expect(chestCommands[1]).not.toBe(baseCommands[1]);
    expect(chest.connectors.leftArmholeSegment.start).toEqual(base.connectors.leftArmholeSegment.start);
    expect(chest.connectors.leftArmholeSegment.end.x).not.toBe(base.connectors.leftArmholeSegment.end.x);

    expect(hemCommands[0]).not.toBe(baseCommands[0]);
    expect(hem.connectors.leftArmholeSegment.start).toEqual(base.connectors.leftArmholeSegment.start);

    expect(armholeCommands[1]).not.toBe(baseCommands[1]);
    expect(armhole.connectors.leftArmholeSegment.end.y).not.toBe(base.connectors.leftArmholeSegment.end.y);
  });

  it("moves set-in shoulder width through the shoulder point without changing underarm depth", () => {
    const base = getFrontGeometry();
    const wider = getFrontGeometry((state) => {
      state.body.shoulderWidth += 6;
    });

    expect(wider.connectors.leftArmholeSegment.start.x).toBeLessThan(base.connectors.leftArmholeSegment.start.x);
    expect(wider.connectors.leftArmholeSegment.start.y).toBe(base.connectors.leftArmholeSegment.start.y);
    expect(wider.connectors.leftArmholeSegment.end).toEqual(base.connectors.leftArmholeSegment.end);
  });

  it("ignores sleeve style when computing sleeve geometry", () => {
    const baseState = createInitialState("M", "template");
    baseState.view = "front";
    baseState.construction = "raglan";

    const baseline = buildSweaterGeometry(sanitizeState(baseState), "front").sleeves.left.outlinePath;

    for (const sleeveStyle of ["short", "three-quarter", "soft-volume"] as const) {
      const nextState = createInitialState("M", "template");
      nextState.view = "front";
      nextState.construction = "raglan";
      nextState.sleeveStyle = sleeveStyle;

      const outlinePath = buildSweaterGeometry(sanitizeState(nextState), "front").sleeves.left.outlinePath;
      expect(outlinePath).toBe(baseline);
    }
  });

  it("lowers raglan point B when upper arm width grows without lifting point A", () => {
    const baseState = createInitialState("M", "template");
    baseState.view = "front";
    baseState.construction = "raglan";
    baseState.sleeves.upperArmWidth = 24;

    const widerState = createInitialState("M", "template");
    widerState.view = "front";
    widerState.construction = "raglan";
    widerState.sleeves.upperArmWidth = 38;

    const base = buildSweaterGeometry(sanitizeState(baseState), "front");
    const wider = buildSweaterGeometry(sanitizeState(widerState), "front");

    expect(wider.connectors.leftArmholeSegment.start.y).toBe(base.connectors.leftArmholeSegment.start.y);
    expect(wider.connectors.leftArmholeSegment.end.y).toBeGreaterThan(base.connectors.leftArmholeSegment.end.y);
  });

  it("moves raglan shoulder and point B when shoulder width changes", () => {
    const baseState = createInitialState("M", "template");
    baseState.view = "front";
    baseState.construction = "raglan";

    const widerState = createInitialState("M", "template");
    widerState.view = "front";
    widerState.construction = "raglan";
    widerState.body.shoulderWidth += 6;

    const base = buildSweaterGeometry(sanitizeState(baseState), "front");
    const wider = buildSweaterGeometry(sanitizeState(widerState), "front");

    expect(wider.connectors.leftArmholeSegment.start.x).toBeLessThan(base.connectors.leftArmholeSegment.start.x);
    expect(wider.connectors.leftArmholeSegment.start.y).toBe(base.connectors.leftArmholeSegment.start.y);
    expect(wider.connectors.leftArmholeSegment.end.y).toBeGreaterThan(base.connectors.leftArmholeSegment.end.y);
  });

  it("uses one flat sleeve scale for equal upper arm and cuff circumferences", () => {
    const geometry = getFrontGeometry((state) => {
      state.body.shoulderWidth = state.body.chestWidth;
      state.sleeves.upperArmWidth = 18;
      state.sleeves.cuffWidth = 18;
    });

    const armholeWidth = pointDistance(
      geometry.connectors.leftArmholeSegment.start,
      geometry.connectors.leftArmholeSegment.end,
    );
    const cuffWidth = pointDistance(
      geometry.connectors.leftCuffSegment.start,
      geometry.connectors.leftCuffSegment.end,
    );

    expect(cuffWidth).toBeCloseTo(armholeWidth, 1);
  });

  it.each(["drop-shoulder", "modified-drop"] as const)(
    "keeps %s sleeves outward and cuff width scaled",
    (construction) => {
      const state = createInitialState("M", "template");
      state.view = "front";
      state.construction = construction;
      state.sleeves.cuffWidth = 18;

      const geometry = buildSweaterGeometry(sanitizeState(state), "front");
      const leftAttachMid = {
        x: (geometry.connectors.leftArmholeSegment.start.x + geometry.connectors.leftArmholeSegment.end.x) / 2,
        y: (geometry.connectors.leftArmholeSegment.start.y + geometry.connectors.leftArmholeSegment.end.y) / 2,
      };
      const leftCuffMid = {
        x: (geometry.connectors.leftCuffSegment.start.x + geometry.connectors.leftCuffSegment.end.x) / 2,
        y: (geometry.connectors.leftCuffSegment.start.y + geometry.connectors.leftCuffSegment.end.y) / 2,
      };
      const rightAttachMid = {
        x: (geometry.connectors.rightArmholeSegment.start.x + geometry.connectors.rightArmholeSegment.end.x) / 2,
        y: (geometry.connectors.rightArmholeSegment.start.y + geometry.connectors.rightArmholeSegment.end.y) / 2,
      };
      const rightCuffMid = {
        x: (geometry.connectors.rightCuffSegment.start.x + geometry.connectors.rightCuffSegment.end.x) / 2,
        y: (geometry.connectors.rightCuffSegment.start.y + geometry.connectors.rightCuffSegment.end.y) / 2,
      };

      expect(leftCuffMid.x).toBeLessThan(leftAttachMid.x);
      expect(rightCuffMid.x).toBeGreaterThan(rightAttachMid.x);
      expect(leftCuffMid.y).toBeGreaterThan(leftAttachMid.y);
      expect(rightCuffMid.y).toBeGreaterThan(rightAttachMid.y);
      expect(pointDistance(geometry.connectors.leftCuffSegment.start, geometry.connectors.leftCuffSegment.end))
        .toBeCloseTo((18 / 2) * PX_PER_CM, 1);
    },
  );
});
