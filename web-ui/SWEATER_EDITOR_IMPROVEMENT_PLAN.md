# ПЛАН УЛУЧШЕНИЯ РЕДАКТОРА СВИТЕРА (Sweater Editor)

> Документ создан по итогам полной инспекции всех модулей редактора.
> Цель: довести конфигуратор до приемлемого визуального и расчётного качества.

---

## 0. Структура модуля (справочно)

```
features/sweater-editor/
  model/
    types.ts            — все типы: state, geometry, calculation, actions
    constants.ts        — YARN_PROFILES, DEFAULT_*, RANGE_LIMITS, PATTERN_MULTIPLIERS
    calculations.ts     — createSection, buildDerivedState, sanitizeState, createInitialState
    reducer.ts          — sweaterEditorReducer (dispatch → sanitizeState)
  geometry/
    buildSweaterGeometry.ts  — SVG geometry engine (body, sleeves, collar, 2.5D projection)
    buildGarmentShell3D.ts   — WebGL mesh builder
  render/
    SweaterCanvas.tsx        — SVG renderer (FabricFill, TrimFill, renderPatternTile)
    SweaterWebGLCanvas.tsx   — WebGL renderer
    GarmentWebGLCanvas.tsx   — WebGL canvas wrapper
  ui/
    SweaterEditorModern.tsx  — Inspector panels + canvas host
    SweaterEditorLegacy.tsx  — Legacy fallback
  index.ts                   — Public re-exports
```

---

## 1. КРИТИЧНО: Цена свитера (82K -> 15-25K)

### 1.1 Корневая причина

Формула стоимости работы (`calculations.ts:544`):

```
workCost = laborHours × laborRatePerHour
```

Текущее значение `laborRatePerHour = 1200` руб/ч (`constants.ts:204`).

Пример расчёта для Alize Lanagold, размер M, лицевая гладь:
| Компонент | Значение |
|-----------|----------|
| Перед (areaDm2) | bustHalf(50) × length(60) / 100 = 30 дм² |
| grams (перед) | 30 × 1.07 × 7 × 1 × 1 ≈ 224.7 г |
| hours (перед) | 224.7 / (17 × 1) ≈ 13.2 ч |
| Спинка | ≈ 13.2 ч |
| Два рукава | ≈ 6-8 ч |
| Воротник + отделка | ≈ 3-4 ч |
| **Итого labor hours** | **≈ 36-40 ч** |
| **workCost** | **40 × 1200 = 48,000 руб** |
| yarnCost | ≈ 7 мотков × 350 = 2,450 руб |
| overheadCost (5%) | ≈ 122 руб |
| baseCost | ≈ 50,572 руб |
| markup 30% | × 1.3 |
| **estimatedPrice** | **≈ 65,744 руб** |

Одна только стоимость работы — **48K** при ставке 1200 руб/ч. Это абсолютно нереально для hand-knit изделия.

### 1.2 Решение

**Задача**: при тех же ~40 ч вязания получить estimatedPrice = 15,000-25,000 руб.

**Расчёт целевой ставки**:
- Целевой baseCost = 25000 / 1.3 ≈ 19,230 руб (верхняя граница)
- Целевой baseCost = 15000 / 1.3 ≈ 11,538 руб (нижняя граница)
- workCost = baseCost - yarnCost - overhead ≈ 19,230 - 2,572 = 16,658 руб
- laborRatePerHour = 16,658 / 40 ≈ **416 руб/ч** (верх)
- laborRatePerHour = (11,538 - 2,572) / 40 ≈ **224 руб/ч** (низ)

**Действия**:

| # | Файл | Изменение |
|---|------|-----------|
| 1 | `constants.ts:204` | `laborRatePerHour: 1200` -> `laborRatePerHour: 350` |
| 2 | `constants.ts:465` | `laborRatePerHour: { min: 300, max: 5000 }` -> `{ min: 100, max: 3000 }` |
| 3 | `calculations.ts:867` | `laborRatePerHour: 1200` (в `createStateFromPreset`) -> `350` |

**Ожидаемый результат**: для Alize Lanagold M → workCost = 40 × 350 = 14,000 руб, baseCost ≈ 16,572, estimatedPrice ≈ **21,544 руб** — в целевом диапазоне.

### 1.3 Дополнительно: пересмотр markup

Текущий `markupPercent: 30` — адекватный. Можно уменьшить до 20% если нужно приблизить к нижней границе:
- estimatedPrice при 20% = 16,572 × 1.2 ≈ 19,887 руб

---

## 2. КРИТИЧНО: Пропорции рукавов (манжета шире плеча)

### 2.1 Корневая причина

Файл: `buildSweaterGeometry.ts`, функция `buildSleeveGeometry` (строка 485+).

Текущая логика:
```typescript
const cuffHalf = (state.sleeves.cuffWidth * PX_PER_CM) / 2;         // 18 * 5.6 / 2 = 50.4 px
const upperLift = state.sleeves.upperArmWidth * PX_PER_CM * volumeFactor;  // 31 * 5.6 * 0.2 = 34.7 px
const elbowLift = state.sleeves.elbowWidth * PX_PER_CM * (0.08 + volumeFactor * 0.35);  // 25 * 5.6 * 0.15 = 21 px
```

**Проблема**: ширина рукава определяется РАЗНЫМИ механизмами сверху и снизу:
- **Сверху** (у плеча): ширина = размер armhole connector (от shoulder до underarm). Зависит от `armholeDepth`, `shoulderWidth`, `chestWidth` тела, НЕ от `upperArmWidth`.  `upperLift` добавляет лишь выпуклость bezier-кривой — визуально увеличивает ширину незначительно.
- **Снизу** (манжета): ширина = `cuffHalf × 2` — это ПРЯМАЯ ЛИНИЯ (`L cuffInner`), полная ширина отрисовывается явно.
- **Результат**: манжета 18 см отрисовывается как 100.8 px прямая линия. А плечо 31 см — как ≈ 34.7 px bezier-выпуклость поверх armhole connector шириной, которая может быть меньше 100.8 px.

Из-за этого манжета ВИЗУАЛЬНО выглядит шире плеча, хотя численно меньше.

### 2.2 Решение

**Стратегия**: привязать ширину рукава напрямую к `upperArmWidth`, `elbowWidth`, `cuffWidth` через линейную интерполяцию вдоль оси рукава, а НЕ через bezier-выпуклость.

**Конкретные изменения** (`buildSweaterGeometry.ts`, функция `buildSleeveGeometry`):

1. Вычислять реальные полуширины на каждом уровне:
```typescript
const upperHalf = (state.sleeves.upperArmWidth * PX_PER_CM) / 2;   // 86.8 px
const elbowHalf = (state.sleeves.elbowWidth * PX_PER_CM) / 2;      // 70 px
const cuffHalf  = (state.sleeves.cuffWidth * PX_PER_CM) / 2;       // 50.4 px
```

2. Построить контрольные точки рукава на 3 уровнях (upper → elbow → cuff) с РЕАЛЬНЫМИ ширинами:
```typescript
// Точка оси рукава на уровне 0% (у плеча), 50% (локоть), 100% (манжета)
const axisMid = add(topMid, scale(axis, sleeveLength * 0.5));    // точка локтя на оси
const axisEnd = add(topMid, scale(axis, sleeveLength));          // точка манжеты на оси

// Outer и inner контуры привязаны к РЕАЛЬНОЙ ширине:
const upperOuter = add(topMid, scale(outward, upperHalf));
const upperInner = add(topMid, scale(inward, upperHalf));
const elbowOuter = add(axisMid, scale(outward, elbowHalf));
const elbowInner = add(axisMid, scale(inward, elbowHalf));
const cuffOuter  = add(axisEnd, scale(outward, cuffHalf));
const cuffInner  = add(axisEnd, scale(inward, cuffHalf));
```

3. Соединить через 2 bezier-сегмента (upper→elbow, elbow→cuff) вместо одного:
```
Outer: upperOuter → C(...) → elbowOuter → C(...) → cuffOuter
Inner: cuffInner → C(...) → elbowInner → C(...) → upperInner
```

4. Armhole connector остаётся как есть, но рукав "стартует" от `upperOuter/upperInner`, а не от connector endpoints. Connector рисуется отдельно как плечевой шов.

**Альтернатива (более простая, менее инвазивная)**:

Оставить текущую bezier-архитектуру, но переработать `outerControl1/2`, `innerControl1/2` так, чтобы кривая ОБЯЗАТЕЛЬНО проходила через точки с корректной шириной:

```typescript
// Перпендикулярная ширина на уровне T=0.25 и T=0.75 вдоль оси:
const t025Width = upperHalf * 0.75 + elbowHalf * 0.25;
const t075Width = elbowHalf * 0.75 + cuffHalf * 0.25;

// Control points расположены так, чтобы bezier проходил через нужную ширину
const outerControl1 = add(
  add(topMid, scale(axis, sleeveLength * 0.25)),
  scale(outward, t025Width + volumeFactor * PX_PER_CM * 2)
);
const outerControl2 = add(
  add(topMid, scale(axis, sleeveLength * 0.75)),
  scale(outward, t075Width + volumeFactor * PX_PER_CM * 1)
);
```

**Рекомендация**: использовать альтернативный подход (менее инвазивный), т.к. он сохраняет существующую структуру path и connector.

### 2.3 Дополнительно

- Убедиться что `topOuter/topInner` (начало рукава) расположены на расстоянии `upperHalf` от `topMid`, а не на armhole connector. Сейчас `topOuter = connector.start`, `topInner = connector.end` — это привязка к пройме, а не к обхвату плеча.
- Для правильных пропорций нужно: начало контура рукава = `topMid ± outward × upperHalf`, а connector рисовать как шов.

---

## 3. КРИТИЧНО: Стили рукавов не различаются

### 3.1 Корневая причина

Файл: `buildSweaterGeometry.ts`, строки 509-524.

Текущие отличия между стилями:

| Стиль | volumeFactor | angleShift | Длина |
|-------|-------------|------------|-------|
| tapered | 0.20 | 0 | `state.sleeves.length` |
| short | 0.14 | +3 | `state.sleeves.length` |
| three-quarter | 0.18 | +2 | `state.sleeves.length` |
| soft-volume | 0.28 | -4 | `state.sleeves.length` |

**Проблема**: ВСЕ стили используют одинаковую длину `state.sleeves.length`! Разница только в `volumeFactor` (незаметная выпуклость bezier) и `angleShift` (2-4 градуса — невидимо).

### 3.2 Решение

**Файл**: `buildSweaterGeometry.ts`, функция `buildSleeveGeometry`.

1. **Добавить множитель длины для каждого стиля**:

```typescript
const lengthMultiplier =
  state.sleeveStyle === "short"         ? 0.35 :   // ~20 см при длине 58
  state.sleeveStyle === "three-quarter" ? 0.70 :   // ~40 см
  state.sleeveStyle === "soft-volume"   ? 1.00 :   // полная длина
  /* tapered */                           1.00;

const effectiveLength = state.sleeves.length * lengthMultiplier;
const sleeveLength = effectiveLength * PX_PER_CM;
```

2. **Увеличить разницу в объёме**:

| Стиль | volumeFactor | Описание визуального отличия |
|-------|-------------|------------------------------|
| tapered | 0.12 | Плотно облегает, сужается к манжете |
| short | 0.08 | Короткий, слегка расклешённый |
| three-quarter | 0.14 | Средней длины, умеренный объём |
| soft-volume | 0.38 | Пышный, "фонарик"-подобный |

3. **Для "short"**: манжета не рисуется (или минимальная), нижний край — прямая линия или лёгкое расклешение.

4. **Для "soft-volume"**: добавить дополнительный "пузырь" через изменение bezier control points — outerControl1 с бОльшим смещением наружу.

5. **Обновить `sanitizeState`** в `calculations.ts`: при выборе "short" автоматически устанавливать `sleeves.cuffWidth` ближе к `elbowWidth` (т.к. манжеты у короткого рукава нет). При "three-quarter" — промежуточная ширина.

### 3.3 Файлы для изменения

| Файл | Что менять |
|------|-----------|
| `buildSweaterGeometry.ts:545` | `sleeveLength = effectiveLength * PX_PER_CM` |
| `buildSweaterGeometry.ts:509-524` | Новые `volumeFactor` значения |
| `calculations.ts` (sanitizeState) | Ограничения мерок для коротких рукавов |
| `constants.ts` (SLEEVE_STYLES) | Обновить labels если нужно |

---

## 4. ВАЖНО: Текстура пряжи (процедурная -> реальная SVG)

### 4.1 Текущее состояние

Файл: `SweaterCanvas.tsx`.

Текущий подход — гибридный:
1. **Bitmap-текстура** из `/textures/*.jpg` — загружается через `<pattern><image>` в SVG. Работает, но:
   - Всего 3 файла: `knitted-fleece-ao.jpg`, `poly-wool-herringbone-ao.jpg`, `knitted-fleece-reference.png`
   - Это общие текстуры "полотна", не конкретной пряжи
   - Opacity 0.24-0.46 — текстура еле видна под основным цветом

2. **Процедурная вязка** (`renderPatternTile`) — SVG strokes/circles для rib/seed/cable/stockinette:
   - Opacity 0.12-0.18 — практически невидима
   - Размер ячейки 4-12px — слишком мелко для визуального эффекта

3. **Lighting/shading** — key-light, ambient-rim, sheen:
   - Хорошая идея, но подавляет текстуру

### 4.2 Решение

**Стратегия**: заменить bitmap-текстуры на РЕАЛЬНЫЕ SVG-паттерны вязаного полотна.

**Шаг 1: Создать SVG-текстуры пряжи**

Создать 5 SVG файлов (по одному на `textureFamily`) в `/public/textures/`:
- `merino-fine.svg` — мелкая лицевая гладь, тонкие петли
- `wool-balanced.svg` — средняя плотность, чёткие петли
- `alpaca-halo.svg` — размытые края, пушистый эффект
- `bulky-loft.svg` — крупные петли, объёмная текстура
- `roving-heavy.svg` — очень крупные петли, грубая вязка

Каждый SVG — seamless tile ~60x60px с V-образными петлями, создающий реалистичный рисунок лицевой глади.

**Пример минимальной SVG-петли** (stockinette tile):
```svg
<svg width="20" height="28" xmlns="http://www.w3.org/2000/svg">
  <path d="M2,14 C2,6 10,6 10,14 C10,6 18,6 18,14"
        stroke="rgba(255,255,255,0.3)" fill="none" stroke-width="1.5"/>
  <path d="M2,28 C2,20 10,20 10,28 C10,20 18,20 18,28"
        stroke="rgba(255,255,255,0.3)" fill="none" stroke-width="1.5"/>
</svg>
```

**Шаг 2: Заменить `textureFamilyConfig`**

```typescript
const textureFamilyConfig = {
  "merino-fine": {
    asset: "/textures/merino-fine.svg",    // SVG вместо JPG
    opacity: 0.55,                          // Увеличить видимость
    proceduralOpacity: 0.0,                 // Убрать процедуру
    ...
  },
  ...
};
```

**Шаг 3: Увеличить размер ячейки pattern**

Текущий `baseTextureCell` даёт 18-30px. Для SVG-текстуры нужно увеличить до 40-80px, чтобы петли были различимы:

```typescript
const baseTextureCell = (textureScale: number, zoneScale: number) =>
  Math.max(40, (24 + textureScale * 2.5) * zoneScale);
```

**Шаг 4: Уменьшить lighting-подавление**

В `FabricFill` (`SweaterCanvas.tsx:229-236`):
- `lightOverlayOpacity`: уменьшить на 30% для всех depth-уровней
- `ambientOpacity`: уменьшить на 25%
- Это позволит текстуре "проступать"

### 4.3 Файлы для изменения

| Файл | Что менять |
|------|-----------|
| `/public/textures/` | Добавить 5 SVG файлов |
| `SweaterCanvas.tsx:46-82` | Обновить `textureFamilyConfig` |
| `SweaterCanvas.tsx:103-104` | Увеличить `baseTextureCell` |
| `SweaterCanvas.tsx:229-235` | Снизить opacity lighting overlay |
| `SweaterCanvas.tsx:111-205` | Опционально: удалить `renderPatternTile` или оставить для кос/жемчуга |

---

## 5. СРЕДНЕ: Общие пропорции модели

### 5.1 Текущие проблемы

- `PX_PER_CM = 5.6` — слишком мал, модель компактная
- `BODY_TOP_Y = 120` — модель сидит низко в viewport 780px
- Viewport 980 x 780 — модель не использует всю площадь
- Пропорция тело/рукава: рукава выглядят слишком толстыми относительно тела

### 5.2 Решение

1. **Увеличить `PX_PER_CM` до 6.2-6.5** — модель станет крупнее и детальнее
2. **Поднять `BODY_TOP_Y` до 80-100** — больше пространства для рукавов
3. **Добавить auto-fit**: после построения geometry, масштабировать viewBox по реальному bounding box
4. **Тонкая настройка**: подобрать `CONSTRUCTION_OFFSETS_CM` экспериментально после фиксов выше

### 5.3 Файлы

| Файл | Строка | Изменение |
|------|--------|-----------|
| `buildSweaterGeometry.ts:19` | `PX_PER_CM` | 5.6 → 6.2 |
| `buildSweaterGeometry.ts:22` | `BODY_TOP_Y` | 120 → 90 |

---

## 6. НИЗКИЙ ПРИОРИТЕТ: Дополнительные улучшения

### 6.1 WebGL renderer (`SweaterWebGLCanvas.tsx`, `buildGarmentShell3D.ts`)

- Сейчас WebGL canvas существует, но не проверен на соответствие пропорциям
- После фикса SVG geometry нужно проверить, что 3D-модель тоже корректна

### 6.2 Валидация мерок

В `sanitizeState` (`calculations.ts:798-801`) уже есть проверки:
```typescript
if (sleeves.elbowWidth > sleeves.upperArmWidth) {
  sleeves.elbowWidth = sleeves.upperArmWidth;
}
if (sleeves.cuffWidth > sleeves.elbowWidth) {
  sleeves.cuffWidth = sleeves.elbowWidth;
}
```

Но в UI нет визуальной обратной связи — пользователь не понимает, почему значение "прыгнуло". Рекомендуется добавить toast/warning при автокоррекции.

### 6.3 Inspector UX

- Секции "Тело", "Рукава", "Воротник" по умолчанию свёрнуты (`DEFAULT_OPEN_SECTIONS`)
- Нет предпросмотра числовых значений в collapsed-состоянии
- Рекомендуется показывать ключевые мерки в заголовке секции

### 6.4 Производительность

- `buildDerivedState` вызывается при КАЖДОМ action через `sanitizeState`
- Для slider-вводов это может быть тяжело
- Рекомендуется debounce на `buildCalculationPreview` (тяжёлая часть)

---

## 7. ПОРЯДОК ВЫПОЛНЕНИЯ

| Приоритет | Задача | Файлы | Статус |
|-----------|--------|-------|--------|
| **P0** | Фикс цены (laborRatePerHour 1200→350) | constants.ts, calculations.ts | DONE |
| **P0** | Фикс пропорций рукавов (3-сегментный bezier) | buildSweaterGeometry.ts | DONE |
| **P0** | Визуальное различие стилей рукавов (lengthMultiplier) | buildSweaterGeometry.ts | DONE |
| **P0** | Фикс зазоров рукав-тело (connectorToPath + outlineStrokePath) | buildSweaterGeometry.ts, SweaterCanvas.tsx, types.ts | DONE |
| **P1** | SVG текстуры пряжи (knit-stitch-tile.svg с brick offset + толстые штрихи) | /public/textures/, SweaterCanvas.tsx | DONE |
| **P1** | Уменьшение размера текстуры (tileScale ÷2) | SweaterCanvas.tsx | DONE |
| **P1** | Различимые силуэты (waist inset ↑, hem adjust, cropped length) | buildSweaterGeometry.ts | DONE |
| **P1** | Общие пропорции модели (PX_PER_CM, BODY_TOP_Y) | buildSweaterGeometry.ts | TODO |
| **P2** | WebGL проверка | SweaterWebGLCanvas.tsx, buildGarmentShell3D.ts | TODO |
| **P2** | UX валидации и inspector | SweaterEditorModern.tsx | TODO |

---

## 8. ТЕСТИРОВАНИЕ

После каждого фикса проверить:

1. **Цена**: размер M, Alize Lanagold, лицевая гладь → **15,000 - 25,000 руб**
2. **Пропорции рукава**: Upper arm 31 см ВИЗУАЛЬНО шире elbow 25 см, elbow шире cuff 18 см
3. **Стили рукавов**: "Короткий" ~35% длины, "Три четверти" ~70% длины, "Мягкий объём" заметно пышнее "Зауженного"
4. **Текстура**: при увеличении видны петли V-образной формы, разные для каждого типа пряжи
5. **Все размеры**: XS → XXL — модель пропорциональна, не выходит за viewport
6. **Все конструкции**: set-in, raglan, drop-shoulder, modified-drop — пропорции сохраняются
7. **3D вид**: three-quarter-right — модель выглядит адекватно
