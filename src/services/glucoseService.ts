import { Q } from '@nozbe/watermelondb';

import { database } from '../storage/database';
import Patient from '../storage/models/Patient';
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

// Статистика измерений глюкозы за день
export type DailyGlucoseStats = {
  count: number;
  average: number | null;
  min: number | null;
  max: number | null;
};

// Точка графика динамики глюкозы
export type GlucoseChartPoint = {
  id: string;
  value: number;
  measuredAt: Date;
};

// Получение текущего профиля пациента
async function getCurrentPatient(): Promise<Patient> {
  const patients = await database.get<Patient>('patients').query().fetch();

  const patient = patients[0];

  if (!patient) {
    throw new Error('Профиль пациента не найден.');
  }

  return patient;
}

// Получение статистики измерений глюкозы за текущий день
export async function getTodayGlucoseStats(): Promise<DailyGlucoseStats> {
  const patient = await getCurrentPatient();

  // Определяем начало и конец текущего дня
  // по локальному времени устройства.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  // Получаем измерения только за текущий день.
  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(
      Q.where('patient_id', patient.id),
      Q.where('measured_at', Q.gte(startOfDay.getTime())),
      Q.where('measured_at', Q.lt(endOfDay.getTime())),
    )
    .fetch();

  // Если измерений нет, возвращаем пустую статистику.
  if (measurements.length === 0) {
    return {
      count: 0,
      average: null,
      min: null,
      max: null,
    };
  }

  const values = measurements.map(measurement => measurement.value);

  const sum = values.reduce((total, value) => total + value, 0);

  return {
    count: values.length,
    average: sum / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

// Получение измерений за выбранный период для графика
export async function getGlucoseMeasurementsForPeriod(
  startDate: Date,
  endDate: Date,
): Promise<GlucoseChartPoint[]> {
  const patient = await getCurrentPatient();

  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(
      Q.where('patient_id', patient.id),
      Q.where('measured_at', Q.gte(startDate.getTime())),
      Q.where('measured_at', Q.lt(endDate.getTime())),
      Q.sortBy('measured_at', Q.asc),
    )
    .fetch();

  return measurements.map(measurement => ({
    id: measurement.id,
    value: measurement.value,
    measuredAt: measurement.measuredAt,
  }));
}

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
    const patient = await getCurrentPatient();

    // Сохраняем измерение глюкозы
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .create(record => {
        record.value = value;
        record.measuredAt = new Date();
        record.tag = tag;
        record.source = source;
        record.patientId = patient.id;
      });

    // Сохраняем количество ХЕ, если оно указано
    if (breadUnits != null) {
      await database.get<Meal>('meals').create(record => {
        record.carbsGrams = null;
        record.breadUnits = breadUnits;
        record.eatenAt = new Date();
        record.measurementId = measurement.id;
        record.patientId = patient.id;
      });
    }

    // Сохраняем дозу инсулина, если она указана
    if (insulinUnits != null && insulinType != null) {
      await database.get<InsulinDose>('insulin_doses').create(record => {
        record.units = insulinUnits;
        record.insulinType = insulinType;
        record.injectedAt = new Date();
        record.measurementId = measurement.id;
        record.patientId = patient.id;
      });
    }
  });
}

// Получение последнего измерения
export async function getLatestGlucoseMeasurement(): Promise<GlucoseMeasurementData | null> {
  const patient = await getCurrentPatient();

  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(
      Q.where('patient_id', patient.id),
      Q.sortBy('measured_at', Q.desc),
      Q.take(1),
    )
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
  const patient = await getCurrentPatient();

  const measurements = await database
    .get<GlucoseMeasurement>('glucose_measurements')
    .query(Q.where('patient_id', patient.id), Q.sortBy('measured_at', Q.desc))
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

// Изменение существующего измерения и дополнительного контекста
export async function updateGlucoseMeasurement(
  id: string,
  value: number,
  tag?: GlucoseMeasurementTag | null,
  context?: GlucoseMeasurementContext,
): Promise<void> {
  // Проверяем, что при указании дозы выбран тип инсулина
  if (context?.insulinUnits != null && !context.insulinType) {
    throw new Error('Необходимо выбрать тип инсулина.');
  }

  await database.write(async () => {
    // Находим измерение
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    const patient = await getCurrentPatient();
    const patientId = measurement.patientId ?? patient.id;

    // Обновляем основное измерение
    await measurement.update(record => {
      record.value = value;
      record.patientId = patientId;

      if (tag !== undefined) {
        record.tag = tag;
      }
    });

    // Если контекст не передан, дополнительные данные не изменяем
    if (context === undefined) {
      return;
    }

    // Получаем связанные записи о питании
    const meals = await database
      .get<Meal>('meals')
      .query(Q.where('measurement_id', id))
      .fetch();

    // Обновляем или удаляем количество ХЕ
    if (context.breadUnits != null) {
      const meal = meals[0];

      if (meal) {
        await meal.update(record => {
          record.breadUnits = context.breadUnits!;
          record.carbsGrams = null;
        });
      } else {
        await database.get<Meal>('meals').create(record => {
          record.carbsGrams = null;
          record.breadUnits = context.breadUnits!;
          record.eatenAt = new Date();
          record.measurementId = id;
          record.patientId = patientId;
        });
      }
    } else {
      for (const meal of meals) {
        await meal.destroyPermanently();
      }
    }

    // Получаем связанные записи об инсулине
    const insulinDoses = await database
      .get<InsulinDose>('insulin_doses')
      .query(Q.where('measurement_id', id))
      .fetch();

    // Обновляем или удаляем дозу инсулина
    if (context.insulinUnits != null) {
      const insulinDose = insulinDoses[0];

      if (insulinDose) {
        await insulinDose.update(record => {
          record.units = context.insulinUnits!;
          record.insulinType = context.insulinType!;
        });
      } else {
        await database.get<InsulinDose>('insulin_doses').create(record => {
          record.units = context.insulinUnits!;
          record.insulinType = context.insulinType!;
          record.injectedAt = new Date();
          record.measurementId = id;
          record.patientId = patientId;
        });
      }
    } else {
      for (const dose of insulinDoses) {
        await dose.destroyPermanently();
      }
    }
  });
}

// Физическое удаление измерения и связанных записей
export async function deleteGlucoseMeasurement(id: string): Promise<void> {
  await database.write(async () => {
    // Находим связанные записи о питании
    const meals = await database
      .get<Meal>('meals')
      .query(Q.where('measurement_id', id))
      .fetch();

    // Находим связанные записи об инсулине
    const insulinDoses = await database
      .get<InsulinDose>('insulin_doses')
      .query(Q.where('measurement_id', id))
      .fetch();

    // Удаляем записи о питании
    for (const meal of meals) {
      await meal.destroyPermanently();
    }

    // Удаляем записи об инсулине
    for (const dose of insulinDoses) {
      await dose.destroyPermanently();
    }

    // Удаляем само измерение
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    await measurement.destroyPermanently();
  });
}
