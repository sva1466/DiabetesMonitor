import { Q } from '@nozbe/watermelondb';

import { database } from '../storage/database';
import GlucoseMeasurement from '../storage/models/GlucoseMeasurement';

// Тип данных, который передаём в интерфейс
export type GlucoseMeasurementData = {
  id: string;
  value: number;
  measuredAt: Date;
};

// Сохранение нового измерения
export async function saveGlucoseMeasurement(value: number): Promise<void> {
  await database.write(async () => {
    await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .create(measurement => {
        measurement.value = value;
        measurement.measuredAt = new Date();
      });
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

  return {
    id: latestMeasurement.id,
    value: latestMeasurement.value,
    measuredAt: latestMeasurement.measuredAt,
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

  return measurements.map(measurement => ({
    id: measurement.id,
    value: measurement.value,
    measuredAt: measurement.measuredAt,
  }));
}

// Изменение существующего измерения
export async function updateGlucoseMeasurement(
  id: string,
  value: number,
): Promise<void> {
  await database.write(async () => {
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    await measurement.update(record => {
      record.value = value;
    });
  });
}

// Удаление измерения
export async function deleteGlucoseMeasurement(id: string): Promise<void> {
  await database.write(async () => {
    const measurement = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .find(id);

    await measurement.markAsDeleted();
  });
}
