import { database } from '../storage/database';

import Patient from '../storage/models/Patient';
import GlucoseMeasurement from '../storage/models/GlucoseMeasurement';
import Meal from '../storage/models/Meal';
import InsulinDose from '../storage/models/InsulinDose';

/**
 * Создаёт профиль пациента, если его ещё нет,
 * и привязывает к нему существующие записи.
 */
export async function initializePatient(): Promise<Patient> {
  return database.write(async () => {
    const patients = await database.get<Patient>('patients').query().fetch();

    let patient = patients[0];

    // Если профиль ещё не создан, создаём его.
    if (!patient) {
      patient = await database.get<Patient>('patients').create(record => {
        record.targetMin = null;
        record.targetMax = null;
        record.alarmThreshold = null;
      });
    }

    // Получаем существующие записи.
    const measurements = await database
      .get<GlucoseMeasurement>('glucose_measurements')
      .query()
      .fetch();

    const meals = await database.get<Meal>('meals').query().fetch();

    const insulinDoses = await database
      .get<InsulinDose>('insulin_doses')
      .query()
      .fetch();

    // Привязываем старые измерения к пациенту.
    for (const measurement of measurements) {
      if (!measurement.patientId) {
        await measurement.update(record => {
          record.patientId = patient.id;
        });
      }
    }

    // Привязываем старые приёмы пищи.
    for (const meal of meals) {
      if (!meal.patientId) {
        await meal.update(record => {
          record.patientId = patient.id;
        });
      }
    }

    // Привязываем старые дозы инсулина.
    for (const dose of insulinDoses) {
      if (!dose.patientId) {
        await dose.update(record => {
          record.patientId = patient.id;
        });
      }
    }

    return patient;
  });
}

/**
 * Получает целевой диапазон глюкозы из профиля пациента.
 */
export async function getPatientTargetRange(): Promise<{
  targetMin: number | null;
  targetMax: number | null;
}> {
  const patients = await database.get<Patient>('patients').query().fetch();

  const patient = patients[0];

  if (!patient) {
    throw new Error('Профиль пациента не найден.');
  }

  return {
    targetMin: patient.targetMin,
    targetMax: patient.targetMax,
  };
}
