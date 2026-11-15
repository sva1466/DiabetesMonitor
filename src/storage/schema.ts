import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const databaseSchema = appSchema({
  version: 3,
  tables: [
    tableSchema({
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

    tableSchema({
      name: 'glucose_measurements',
      columns: [
        {
          name: 'value',
          type: 'number',
        },
        {
          name: 'measured_at',
          type: 'number',
        },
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
        {
          name: 'patient_id',
          type: 'string',
          isOptional: true,
          isIndexed: true,
        },
      ],
    }),

    tableSchema({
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
        {
          name: 'patient_id',
          type: 'string',
          isOptional: true,
          isIndexed: true,
        },
      ],
    }),

    tableSchema({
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
        {
          name: 'patient_id',
          type: 'string',
          isOptional: true,
          isIndexed: true,
        },
      ],
    }),
  ],
});
