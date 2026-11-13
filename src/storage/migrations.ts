import {
  schemaMigrations,
  addColumns,
  createTable,
} from '@nozbe/watermelondb/Schema/migrations';

export const migrations = schemaMigrations({
  migrations: [
    {
      toVersion: 2,
      steps: [
        // Добавляем контекст к существующим измерениям.
        addColumns({
          table: 'glucose_measurements',
          columns: [
            {
              name: 'tag',
              type: 'string',
              isOptional: true,
            },
            {
              name: 'source',
              type: 'string',
              isOptional: true,
            },
          ],
        }),

        // Создаём таблицу питания.
        createTable({
          name: 'meals',
          columns: [
            {
              name: 'carbs_grams',
              type: 'number',
              isOptional: true,
            },
            {
              name: 'bread_units',
              type: 'number',
              isOptional: true,
            },
            {
              name: 'eaten_at',
              type: 'number',
            },
            {
              name: 'measurement_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),

        // Создаём таблицу введённого инсулина.
        createTable({
          name: 'insulin_doses',
          columns: [
            {
              name: 'units',
              type: 'number',
            },
            {
              name: 'insulin_type',
              type: 'string',
            },
            {
              name: 'injected_at',
              type: 'number',
            },
            {
              name: 'measurement_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),
      ],
    },
  ],
});
