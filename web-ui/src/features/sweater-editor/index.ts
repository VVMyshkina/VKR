// Public API фичи SVG/WebGL-редактора свитера.
// Наружу отдаём только актуальный редактор, geometry-builder, reducer и доменные типы,
// чтобы страницы приложения не зависели от внутренней структуры render/model/ui слоёв.
export { SweaterEditor } from "./ui/SweaterEditorModern";
export { buildSweaterGeometry } from "./geometry/buildSweaterGeometry";
export { sweaterEditorInitialState, sweaterEditorReducer } from "./model/reducer";
export type {
  CalculationInput,
  CalculationPreview,
  ConnectorSegment,
  DerivedState,
  MakerSpec,
  MeasurementSnapshot,
  SweaterAction,
  SweaterEditorState,
  SweaterGeometry,
} from "./model/types";
