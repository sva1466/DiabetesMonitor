import { getGlucoseMeasurements } from './glucoseService';
import type { GlucoseMeasurementData } from './glucoseService';

const modelData =
  require('../../assets/ml/random_forest_glucose_4x_day.json') as ModelFile;

const MEASUREMENT_HOURS = [8, 13, 19, 23];
const TOLERANCE_MINUTES = 15;
const HISTORY_COUNT = 4;
const MMOL_TO_MGDL = 18.0182;

interface TreeNode {
  left: number;
  right: number;
  feature: number;
  threshold: number;
  probability: number;
}

interface ForestModel {
  n_estimators: number;
  positive_class_index: number;
  trees: TreeNode[][];
}

interface ModelFile {
  name: string;
  version: string;
  input_unit: string;
  positive_class: number;
  features: string[];
  n_features: number;
  training_samples: number;
  participants: number;
  model_params: Record<string, unknown>;
  models: {
    A_30_60: ForestModel;
    B_60_120: ForestModel;
    C_120_240: ForestModel;
  };
}

interface FeatureVector {
  glucose_current: number;
  glucose_prev_1: number;
  glucose_prev_2: number;
  glucose_prev_3: number;

  minutes_since_prev_1: number;
  minutes_since_prev_2: number;
  minutes_since_prev_3: number;

  measurement_hour: number;

  delta_1: number;
  delta_2: number;
  delta_3: number;

  rate_1: number;
  rate_2: number;

  glucose_mean_4: number;
  glucose_min_4: number;
  glucose_max_4: number;
  glucose_std_4: number;
}

interface MatchedMeasurement {
  measurement: GlucoseMeasurementData;
  scheduledTime: Date;
}

export interface GlucosePredictionInputSnapshotItem {
  id: string;
  value: number;
  measuredAt: number;
  tag: string | null;
  source: string | null;
  breadUnits: number | null;
  insulinUnits: number | null;
  insulinType: string | null;
}

export type GlucosePredictionResult =
  | {
      status: 'ready';
      measuredAt: Date;
      inputMeasurementIds: string[];
      inputSnapshot: GlucosePredictionInputSnapshotItem[];
      probabilities: {
        A_30_60: number;
        B_60_120: number;
        C_120_240: number;
      };
    }
  | {
      status: 'insufficient_history';
    }
  | {
      status: 'invalid_history';
      message: string;
    };

/**
 * Находит ближайшее время измерения из расписания:
 * 08:00, 13:00, 19:00 или 23:00.
 *
 * Учитывается допуск ±15 минут.
 */
function findScheduledTime(measuredAt: Date): Date | null {
  const candidates: Date[] = [];

  for (let dayOffset = -1; dayOffset <= 1; dayOffset++) {
    for (const hour of MEASUREMENT_HOURS) {
      const candidate = new Date(measuredAt);

      candidate.setDate(candidate.getDate() + dayOffset);
      candidate.setHours(hour, 0, 0, 0);

      candidates.push(candidate);
    }
  }

  let closestCandidate: Date | null = null;
  let smallestDifference = Infinity;

  for (const candidate of candidates) {
    const difference = Math.abs(measuredAt.getTime() - candidate.getTime());

    const differenceMinutes = difference / 60000;

    if (
      differenceMinutes <= TOLERANCE_MINUTES &&
      difference < smallestDifference
    ) {
      smallestDifference = difference;
      closestCandidate = candidate;
    }
  }

  return closestCandidate;
}

/**
 * Сопоставляет измерения с расписанием.
 *
 * Если несколько измерений попали в один слот,
 * выбирается ближайшее к запланированному времени.
 */
function getMatchedMeasurements(
  measurements: GlucoseMeasurementData[],
): MatchedMeasurement[] {
  const matchedBySlot = new Map<string, MatchedMeasurement>();

  for (const measurement of measurements) {
    if (
      !Number.isFinite(measurement.value) ||
      measurement.value <= 0 ||
      !(measurement.measuredAt instanceof Date) ||
      !Number.isFinite(measurement.measuredAt.getTime())
    ) {
      continue;
    }

    const scheduledTime = findScheduledTime(measurement.measuredAt);

    if (!scheduledTime) {
      continue;
    }

    const slotKey = scheduledTime.getTime().toString();
    const existing = matchedBySlot.get(slotKey);

    const currentDifference = Math.abs(
      measurement.measuredAt.getTime() - scheduledTime.getTime(),
    );

    if (!existing) {
      matchedBySlot.set(slotKey, {
        measurement,
        scheduledTime,
      });

      continue;
    }

    const existingDifference = Math.abs(
      existing.measurement.measuredAt.getTime() -
        existing.scheduledTime.getTime(),
    );

    if (currentDifference < existingDifference) {
      matchedBySlot.set(slotKey, {
        measurement,
        scheduledTime,
      });
    }
  }

  return Array.from(matchedBySlot.values()).sort(
    (a, b) =>
      a.measurement.measuredAt.getTime() - b.measurement.measuredAt.getTime(),
  );
}

/**
 * Создаёт снимок входных данных последних четырёх
 * измерений, соответствующих расписанию модели.
 *
 * В снимок входят как признаки модели, так и контекст.
 */
function buildInputSnapshot(
  history: MatchedMeasurement[],
): GlucosePredictionInputSnapshotItem[] {
  return history.map(({ measurement }) => ({
    id: measurement.id,
    value: measurement.value,
    measuredAt: measurement.measuredAt.getTime(),
    tag: measurement.tag ?? null,
    source: measurement.source ?? null,
    breadUnits: measurement.breadUnits ?? null,
    insulinUnits: measurement.insulinUnits ?? null,
    insulinType: measurement.insulinType ?? null,
  }));
}

/**
 * Возвращает ID последних четырёх подходящих измерений.
 */
export function getPredictionInputMeasurementIds(
  measurements: GlucoseMeasurementData[],
): string[] | null {
  const matched = getMatchedMeasurements(measurements);

  if (matched.length < HISTORY_COUNT) {
    return null;
  }

  return matched.slice(-HISTORY_COUNT).map(item => item.measurement.id);
}

/**
 * Возвращает снимок последних четырёх подходящих измерений.
 *
 * Используется для проверки актуальности прогноза.
 */
export function getPredictionInputSnapshot(
  measurements: GlucoseMeasurementData[],
): GlucosePredictionInputSnapshotItem[] | null {
  const matched = getMatchedMeasurements(measurements);

  if (matched.length < HISTORY_COUNT) {
    return null;
  }

  const history = matched.slice(-HISTORY_COUNT);

  return buildInputSnapshot(history);
}

/**
 * Формирует 17 признаков для Random Forest.
 *
 * История должна содержать четыре измерения
 * в хронологическом порядке: от старого к новому.
 */
function buildFeatures(history: MatchedMeasurement[]): FeatureVector {
  const measurements = history.map(item => item.measurement);

  const glucoseValues = measurements.map(item => item.value * MMOL_TO_MGDL);

  const glucoseCurrent = glucoseValues[3];
  const glucosePrev1 = glucoseValues[2];
  const glucosePrev2 = glucoseValues[1];
  const glucosePrev3 = glucoseValues[0];

  const currentTime = measurements[3].measuredAt.getTime();

  const previousTime1 = measurements[2].measuredAt.getTime();
  const previousTime2 = measurements[1].measuredAt.getTime();
  const previousTime3 = measurements[0].measuredAt.getTime();

  const minutesSincePrev1 = (currentTime - previousTime1) / 60000;

  const minutesSincePrev2 = (currentTime - previousTime2) / 60000;

  const minutesSincePrev3 = (currentTime - previousTime3) / 60000;

  const delta1 = glucoseCurrent - glucosePrev1;
  const delta2 = glucoseCurrent - glucosePrev2;
  const delta3 = glucoseCurrent - glucosePrev3;

  const rate1 = delta1 / minutesSincePrev1;
  const rate2 = delta2 / minutesSincePrev2;

  const glucoseMean4 =
    glucoseValues.reduce((sum, value) => sum + value, 0) / glucoseValues.length;

  const glucoseMin4 = Math.min(...glucoseValues);
  const glucoseMax4 = Math.max(...glucoseValues);

  // Выборочное стандартное отклонение: ddof = 1.
  const variance =
    glucoseValues.reduce(
      (sum, value) => sum + Math.pow(value - glucoseMean4, 2),
      0,
    ) /
    (glucoseValues.length - 1);

  const glucoseStd4 = Math.sqrt(variance);

  return {
    glucose_current: glucoseCurrent,
    glucose_prev_1: glucosePrev1,
    glucose_prev_2: glucosePrev2,
    glucose_prev_3: glucosePrev3,

    minutes_since_prev_1: minutesSincePrev1,
    minutes_since_prev_2: minutesSincePrev2,
    minutes_since_prev_3: minutesSincePrev3,

    measurement_hour: measurements[3].measuredAt.getHours(),

    delta_1: delta1,
    delta_2: delta2,
    delta_3: delta3,

    rate_1: rate1,
    rate_2: rate2,

    glucose_mean_4: glucoseMean4,
    glucose_min_4: glucoseMin4,
    glucose_max_4: glucoseMax4,
    glucose_std_4: glucoseStd4,
  };
}

/**
 * Выполняет предсказание одним деревом Random Forest.
 */
function predictTree(tree: TreeNode[], features: FeatureVector): number {
  let nodeIndex = 0;
  let iterations = 0;

  while (iterations < tree.length) {
    const node = tree[nodeIndex];

    if (!node) {
      throw new Error('Некорректная структура дерева модели.');
    }

    // Лист дерева.
    if (node.feature === -1) {
      return node.probability;
    }

    if (node.feature < 0 || node.feature >= modelData.features.length) {
      throw new Error('Некорректный индекс признака модели.');
    }

    const featureName = modelData.features[node.feature] as keyof FeatureVector;

    // Воспроизводим преобразование sklearn float32.
    const value = Math.fround(features[featureName]);

    nodeIndex = value <= node.threshold ? node.left : node.right;

    iterations++;
  }

  throw new Error('Не удалось завершить обход дерева модели.');
}

/**
 * Получает среднюю вероятность по всем деревьям леса.
 */
function predictForest(forest: ForestModel, features: FeatureVector): number {
  if (!Array.isArray(forest.trees) || forest.trees.length === 0) {
    throw new Error('Модель Random Forest не содержит деревьев.');
  }

  const featureValues = modelData.features.map(
    featureName => features[featureName as keyof FeatureVector],
  );

  if (
    featureValues.length !== modelData.n_features ||
    featureValues.some(value => !Number.isFinite(value))
  ) {
    throw new Error('Некорректные входные признаки модели.');
  }

  let probabilitySum = 0;

  for (const tree of forest.trees) {
    probabilitySum += predictTree(tree, features);
  }

  return probabilitySum / forest.trees.length;
}

/**
 * Основная функция прогнозирования.
 *
 * Принимает измерения как аргумент.
 * Это позволяет использовать реальные и демонстрационные данные.
 */
export async function predictHypoglycemiaRiskFromMeasurements(
  measurements: GlucoseMeasurementData[],
): Promise<GlucosePredictionResult> {
  try {
    const matched = getMatchedMeasurements(measurements);

    if (matched.length < HISTORY_COUNT) {
      return {
        status: 'insufficient_history',
      };
    }

    const history = matched.slice(-HISTORY_COUNT);

    // Проверяем хронологический порядок измерений.
    for (let i = 1; i < history.length; i++) {
      const previousTime = history[i - 1].measurement.measuredAt.getTime();

      const currentTime = history[i].measurement.measuredAt.getTime();

      if (currentTime <= previousTime) {
        return {
          status: 'invalid_history',
          message: 'Нарушен порядок измерений по времени.',
        };
      }
    }

    const features = buildFeatures(history);

    const probabilities = {
      A_30_60: predictForest(modelData.models.A_30_60, features),

      B_60_120: predictForest(modelData.models.B_60_120, features),

      C_120_240: predictForest(modelData.models.C_120_240, features),
    };

    return {
      status: 'ready',
      measuredAt: history[3].measurement.measuredAt,

      inputMeasurementIds: history.map(item => item.measurement.id),

      inputSnapshot: buildInputSnapshot(history),

      probabilities,
    };
  } catch (error) {
    console.error('[ML] Ошибка прогнозирования:', error);

    return {
      status: 'invalid_history',
      message:
        error instanceof Error
          ? error.message
          : 'Неизвестная ошибка при расчёте прогноза.',
    };
  }
}

/**
 * Прогнозирование по реальным измерениям из базы данных.
 */
export async function predictHypoglycemiaRisk(): Promise<GlucosePredictionResult> {
  const measurements = await getGlucoseMeasurements();

  return predictHypoglycemiaRiskFromMeasurements(measurements);
}
