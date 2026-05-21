import { PATTERN_MULTIPLIERS } from "./constants";
import { createInitialState, createStateFromPreset, sanitizeState } from "./calculations";
import type { SweaterAction, SweaterEditorState } from "./types";

const legacyStitchFromPreset = (preset: keyof typeof PATTERN_MULTIPLIERS) =>
  PATTERN_MULTIPLIERS[preset].legacyStitch;

export const sweaterEditorInitialState = createInitialState();

export const sweaterEditorReducer = (
  state: SweaterEditorState,
  action: SweaterAction,
): SweaterEditorState => {
  switch (action.type) {
    case "set-mode": {
      return sanitizeState({
        ...state,
        ...createStateFromPreset(state.sizePreset, action.mode),
        validation: state.validation,
        derived: state.derived,
      });
    }
    case "set-view":
      return sanitizeState({ ...state, view: action.view });
    case "set-size-preset":
      return sanitizeState({
        ...state,
        ...createStateFromPreset(action.preset, state.mode),
        construction: state.construction,
        silhouette: state.silhouette,
        sleeveStyle: state.sleeveStyle,
        collarStyle: state.collarStyle,
        pattern: state.pattern,
        details: state.details,
        yarnProfileId: state.yarnProfileId,
        production: state.production,
        fitEase: state.fitEase,
        validation: state.validation,
        derived: state.derived,
      });
    case "set-fit-ease":
      return sanitizeState({ ...state, fitEase: action.value });
    case "set-construction":
      return sanitizeState({ ...state, construction: action.construction });
    case "set-silhouette":
      return sanitizeState({ ...state, silhouette: action.silhouette });
    case "set-sleeve-style":
      return sanitizeState({ ...state, sleeveStyle: action.sleeveStyle });
    case "set-collar-style":
      return sanitizeState({ ...state, collarStyle: action.collarStyle });
    case "set-active-part":
      return sanitizeState({ ...state, activePart: action.part });
    case "update-body":
      return sanitizeState({
        ...state,
        body: { ...state.body, [action.field]: action.value },
      });
    case "update-sleeves":
      return sanitizeState({
        ...state,
        sleeves: { ...state.sleeves, [action.field]: action.value },
      });
    case "update-collar":
      return sanitizeState({
        ...state,
        collar: { ...state.collar, [action.field]: action.value },
      });
    case "update-pattern": {
      const nextPattern = { ...state.pattern, [action.field]: action.value };

      if (action.field === "stitch") {
        const presetByLegacy = {
          stockinette: "stockinette",
          rib: "decorative-rib",
          seed: "pearl",
          cable: "cable",
        } as const;
        nextPattern.zones = {
          ...state.pattern.zones,
          body: {
            ...state.pattern.zones.body,
            preset: presetByLegacy[action.value as typeof state.pattern.stitch],
          },
        };
      }

      if (
        action.field === "colorMode" ||
        action.field === "stripeCount" ||
        action.field === "primaryColor" ||
        action.field === "secondaryColor" ||
        action.field === "accentColor"
      ) {
        nextPattern.zones = {
          ...state.pattern.zones,
          body: {
            ...state.pattern.zones.body,
            [action.field]: action.value,
          },
        };
      }

      return sanitizeState({
        ...state,
        pattern: nextPattern,
      });
    }
    case "update-pattern-zone": {
      const nextZones = {
        ...state.pattern.zones,
        [action.zone]: {
          ...state.pattern.zones[action.zone],
          [action.field]: action.value,
        },
      };
      const nextPattern =
        action.zone === "body"
          ? {
              ...state.pattern,
              stitch:
                action.field === "preset"
                  ? legacyStitchFromPreset(action.value as keyof typeof PATTERN_MULTIPLIERS)
                  : legacyStitchFromPreset(nextZones.body.preset),
              colorMode:
                action.field === "colorMode"
                  ? (action.value as typeof state.pattern.colorMode)
                  : nextZones.body.colorMode,
              stripeCount:
                action.field === "stripeCount"
                  ? (action.value as number)
                  : nextZones.body.stripeCount,
              primaryColor:
                action.field === "primaryColor"
                  ? (action.value as string)
                  : nextZones.body.primaryColor,
              secondaryColor:
                action.field === "secondaryColor"
                  ? (action.value as string)
                  : nextZones.body.secondaryColor,
              accentColor:
                action.field === "accentColor"
                  ? (action.value as string)
                  : nextZones.body.accentColor,
              zones: nextZones,
            }
          : {
              ...state.pattern,
              zones: nextZones,
            };

      return sanitizeState({
        ...state,
        pattern: nextPattern,
      });
    }
    case "update-trim-pattern":
      return sanitizeState({
        ...state,
        pattern: {
          ...state.pattern,
          trims: {
            ...state.pattern.trims,
            [action.trim]: {
              ...state.pattern.trims[action.trim],
              [action.field]: action.value,
            },
          },
        },
      });
    case "toggle-detail":
      return sanitizeState({
        ...state,
        details: {
          ...state.details,
          [action.field]: !state.details[action.field],
        },
      });
    case "update-detail":
      return sanitizeState({
        ...state,
        details: {
          ...state.details,
          [action.field]: action.value,
        },
      });
    case "set-yarn-profile":
      return sanitizeState({ ...state, yarnProfileId: action.yarnProfileId });
    case "update-production":
      return sanitizeState({
        ...state,
        production: {
          ...state.production,
          [action.field]: action.value,
        },
      });
    case "reset-template":
      return createInitialState(state.sizePreset, "template");
    case "reset-custom":
      return createInitialState(state.sizePreset, "custom");
    default:
      return state;
  }
};
