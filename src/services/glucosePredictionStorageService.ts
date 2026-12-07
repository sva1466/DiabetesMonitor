import { Q } from '@nozbe/watermelondb';

import { database } from '../storage/database';
import Patient from '../storage/models/Patient';
import GlucosePrediction from '../storage/models/GlucosePrediction';

import { getGlucoseMeasurements } from './glucoseService';

import type { GlucoseMeasurementData } from './glucoseService';

import { getPredictionInputSnapshot } from './glucosePredictionService';

import type {
  GlucosePredictionResult,
  GlucosePredictionInputSnapshotItem,
} from './glucosePredictionService';

type ReadyPrediction = Extract<GlucosePredictionResult, { status: 'ready' }>;

/**
 * Получает текущий профиль пациента.
 */
async function getCurrentPatient(): Promise<Patient> {
  const patients = await database.get<Patient>('patients').query().fetch();

  const patient = patients[0];

  if (!patient) {
    throw new Error('Профиль пациента не найден.');
  }

  return patient;
}

/**
 * Сохраняет рассчитанный прогноз в отдельную таблицу.
 *
 * isDemo = false — прогноз по реальным измерениям.
 * isDemo = true  — прогноз по демонстрационным данным.
 */
export async function saveGlucosePrediction(
  result: ReadyPrediction,
  isDemo = false,
): Promise<void> {
  const patient = await getCurrentPatient();

  await database.write(async () => {
    await database
      .get<GlucosePrediction>('glucose_predictions')
      .create(record => {
        record.probability30_60 = result.probabilities.A_30_60;

        record.probability60_120 = result.probabilities.B_60_120;

        record.probability120_240 = result.probabilities.C_120_240;

        record.calculatedAt = new Date();

        record.measuredAt = result.measuredAt;

        record.inputMeasurementIds = JSON.stringify(result.inputMeasurementIds);

        record.inputSnapshot = JSON.stringify(result.inputSnapshot);

        record.isDemo = isDemo;

        record.patientId = patient.id;
      });
  });
}

/**
 * Получает последний сохранённый прогноз.
 *
 * По умолчанию возвращает прогноз по реальным измерениям.
 * Если isDemo = true, возвращает демонстрационный прогноз.
 */
export async function getLatestGlucosePrediction(
  isDemo = false,
): Promise<GlucosePrediction | null> {
  const patient = await getCurrentPatient();

  const predictions = await database
    .get<GlucosePrediction>('glucose_predictions')
    .query(
      Q.where('patient_id', patient.id),
      Q.where('is_demo', isDemo),
      Q.sortBy('calculated_at', Q.desc),
      Q.take(1),
    )
    .fetch();

  return predictions[0] ?? null;
}

/**
 * Проверяет, совпадает ли сохранённый снимок
 * с текущими четырьмя подходящими измерениями.
 *
 * Изменение любого поля снимка делает прогноз устаревшим.
 */
export async function isGlucosePredictionStale(
  prediction: GlucosePrediction,
): Promise<boolean> {
  // Демонстрационные данные не связаны с реальной историей.
  if (prediction.isDemo) {
    return false;
  }

  // Старые прогнозы, сохранённые до появления снимка,
  // считаются устаревшими.
  if (!prediction.inputSnapshot) {
    return true;
  }

  const measurements: GlucoseMeasurementData[] = await getGlucoseMeasurements();

  const currentSnapshot = getPredictionInputSnapshot(measurements);

  if (!currentSnapshot) {
    return true;
  }

  let savedSnapshot: GlucosePredictionInputSnapshotItem[];

  try {
    savedSnapshot = JSON.parse(
      prediction.inputSnapshot,
    ) as GlucosePredictionInputSnapshotItem[];
  } catch {
    return true;
  }

  if (
    !Array.isArray(savedSnapshot) ||
    savedSnapshot.length !== currentSnapshot.length
  ) {
    return true;
  }

  // Сравниваем снимки по порядку:
  // ID, значение, время и контекст каждого измерения.
  return JSON.stringify(savedSnapshot) !== JSON.stringify(currentSnapshot);
}
