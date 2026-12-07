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

    {
      toVersion: 3,
      steps: [
        // Создаём профиль единственного пациента.
        createTable({
          name: 'patients',
          columns: [
            {
              name: 'target_min',
              type: 'number',
              isOptional: true,
            },
            {
              name: 'target_max',
              type: 'number',
              isOptional: true,
            },
            {
              name: 'alarm_threshold',
              type: 'number',
              isOptional: true,
            },
          ],
        }),

        // Добавляем связь с пациентом к существующим измерениям.
        addColumns({
          table: 'glucose_measurements',
          columns: [
            {
              name: 'patient_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),

        // Добавляем связь с пациентом к приёмам пищи.
        addColumns({
          table: 'meals',
          columns: [
            {
              name: 'patient_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),

        // Добавляем связь с пациентом к дозам инсулина.
        addColumns({
          table: 'insulin_doses',
          columns: [
            {
              name: 'patient_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),
      ],
    },

    {
      toVersion: 4,
      steps: [
        // Создаём таблицу сохранённых прогнозов.
        createTable({
          name: 'glucose_predictions',
          columns: [
            {
              name: 'probability_30_60',
              type: 'number',
            },
            {
              name: 'probability_60_120',
              type: 'number',
            },
            {
              name: 'probability_120_240',
              type: 'number',
            },
            {
              name: 'calculated_at',
              type: 'number',
            },
            {
              name: 'measured_at',
              type: 'number',
            },
            {
              name: 'input_measurement_ids',
              type: 'string',
            },
            {
              name: 'is_demo',
              type: 'boolean',
            },
            {
              name: 'patient_id',
              type: 'string',
              isOptional: true,
              isIndexed: true,
            },
          ],
        }),
      ],
    },

    {
      toVersion: 5,
      steps: [
        // Добавляем снимок исходных данных прогноза.
        addColumns({
          table: 'glucose_predictions',
          columns: [
            {
              name: 'input_snapshot',
              type: 'string',
              isOptional: true,
            },
          ],
        }),
      ],
    },
  ],
});
