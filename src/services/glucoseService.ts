import { Q } from '@nozbe/watermelondb';

import { database } from '../storage/database';
import GlucoseMeasurement from '../storage/models/GlucoseMeasurement';
import Meal from '../storage/models/Meal';
import InsulinDose from '../storage/models/InsulinDose';

// Возможные значения контекста измерения
export type GlucoseMeasurementTag =
  | 'before_meal'
  | 'after_meal'
  | 'before_sleep';

// Источник получения показания
export type GlucoseMeasurementSource = 'manual' | 'ocr';

// Тип инсулина
export type InsulinType = 'short' | 'prolonged';

// Дополнительный контекст измерения
export type GlucoseMeasurementContext = {
  breadUnits?: number | null;
  insulinUnits?: number | null;
  insulinType?: InsulinType | null;
};

// Данные измерения, передаваемые в интерфейс
export type GlucoseMeasurementData = {
  id: string;
  value: number;
  measuredAt: Date;
  tag: GlucoseMeasurementTag | null;
  source: GlucoseMeasurementSource | null;
  breadUnits: number | null;
  insulinUnits: number | null;
  insulinType: InsulinType | null;
};

// Сохранение измерения и дополнительного контекста
export async function saveGlucoseMeasurement(
  value: number,
  tag: GlucoseMeasurementTag | null = null,
  source: GlucoseMeasurementSource = 'manual',
  context: GlucoseMeasurementContext = {},
): Promise<void> {
  const { breadUnits, insulinUnits, insulinType } = context;

  if (insulinUnits != null && !insulinType) {
    throw new Error('Необходимо выбрать тип инсулина.');
  }

  await database.write(async () => {
    // Сохраняем измерение глюкозы
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .create(record => {
        record.value = value;
        record.measuredAt = new Date();
        record.tag = tag;
        record.source = source;
      });

    // Сохраняем количество ХЕ, если оно указано
    if (breadUnits != null) {
      await database.get<Meal>('meals').create(record => {
        record.carbsGrams = null;
        record.breadUnits = breadUnits;
        record.eatenAt = new Date();
        record.measurementId = measurement.id;
      });
    }

    // Сохраняем дозу инсулина, если она указана
    if (insulinUnits != null && insulinType != null) {
      await database.get<InsulinDose>('insulin_doses').create(record => {
        record.units = insulinUnits;
        record.insulinType = insulinType;
        record.injectedAt = new Date();
        record.measurementId = measurement.id;
      });
    }
  });
}

// Получение последнего измерения
export async function getLatestGlucoseMeasurement(): Promise<GlucoseMeasurementData | null> {
  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(Q.sortBy('measured_at', Q.desc), Q.take(1))
    .fetch();

  const latestMeasurement = measurements[0];

  if (!latestMeasurement) {
    return null;
  }

  // Получаем связанные данные о питании
  const meals = await database
    .get<Meal>('meals')
    .query(Q.where('measurement_id', latestMeasurement.id))
    .fetch();

  // Получаем связанные данные об инсулине
  const insulinDoses = await database
    .get<InsulinDose>('insulin_doses')
    .query(Q.where('measurement_id', latestMeasurement.id))
    .fetch();

  const meal = meals[0] ?? null;
  const insulinDose = insulinDoses[0] ?? null;

  return {
    id: latestMeasurement.id,
    value: latestMeasurement.value,
    measuredAt: latestMeasurement.measuredAt,
    tag: latestMeasurement.tag as GlucoseMeasurementTag | null,
    source: latestMeasurement.source as GlucoseMeasurementSource | null,
    breadUnits: meal?.breadUnits ?? null,
    insulinUnits: insulinDose?.units ?? null,
    insulinType: (insulinDose?.insulinType as InsulinType) ?? null,
  };
}

// Получение всей истории измерений
export async function getGlucoseMeasurements(): Promise<
  GlucoseMeasurementData[]
> {
  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(Q.sortBy('measured_at', Q.desc))
    .fetch();

  const result: GlucoseMeasurementData[] = [];

  for (const measurement of measurements) {
    // Получаем связанные данные о питании
    const meals = await database
      .get<Meal>('meals')
      .query(Q.where('measurement_id', measurement.id))
      .fetch();

    // Получаем связанные данные об инсулине
    const insulinDoses = await database
      .get<InsulinDose>('insulin_doses')
      .query(Q.where('measurement_id', measurement.id))
      .fetch();

    const meal = meals[0] ?? null;
    const insulinDose = insulinDoses[0] ?? null;

    result.push({
      id: measurement.id,
      value: measurement.value,
      measuredAt: measurement.measuredAt,
      tag: measurement.tag as GlucoseMeasurementTag | null,
      source: measurement.source as GlucoseMeasurementSource | null,
      breadUnits: meal?.breadUnits ?? null,
      insulinUnits: insulinDose?.units ?? null,
      insulinType: (insulinDose?.insulinType as InsulinType) ?? null,
    });
  }

  return result;
}

// Изменение существующего измерения
export async function updateGlucoseMeasurement(
  id: string,
  value: number,
  tag?: GlucoseMeasurementTag | null,
): Promise<void> {
  await database.write(async () => {
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    await measurement.update(record => {
      record.value = value;

      if (tag !== undefined) {
        record.tag = tag;
      }
    });
  });
}

// Физическое удаление измерения
export async function deleteGlucoseMeasurement(id: string): Promise<void> {
  await database.write(async () => {
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    await measurement.destroyPermanently();
  });
}
