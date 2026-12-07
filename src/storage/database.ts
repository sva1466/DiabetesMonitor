import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { databaseSchema } from './schema';
import { migrations } from './migrations';

import GlucoseMeasurement from './models/GlucoseMeasurement';
import Meal from './models/Meal';
import InsulinDose from './models/InsulinDose';
import Patient from './models/Patient';
import GlucosePrediction from './models/GlucosePrediction';

// Создаём адаптер для локальной SQLite-базы
const adapter = new SQLiteAdapter({
  schema: databaseSchema,
  migrations,
  dbName: 'DiabetesMonitor',
  jsi: false,

  onSetUpError: (error: Error) => {
    console.error('Ошибка инициализации WatermelonDB:', error);
  },
});

// Создаём экземпляр базы данных
export const database = new Database({
  adapter,
  modelClasses: [
    Patient,
    GlucoseMeasurement,
    Meal,
    InsulinDose,
    GlucosePrediction,
  ],
});
