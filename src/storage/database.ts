import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { databaseSchema } from './schema';
import GlucoseMeasurement from './models/GlucoseMeasurement';

// Создаём адаптер для локальной SQLite-базы
const adapter = new SQLiteAdapter({
  schema: databaseSchema,
  dbName: 'DiabetesMonitor',
  jsi: false,

  onSetUpError: (error: Error) => {
    console.error('Ошибка инициализации WatermelonDB:', error);
  },
});

// Создаём экземпляр базы данных
export const database = new Database({
  adapter,
  modelClasses: [GlucoseMeasurement],
});
