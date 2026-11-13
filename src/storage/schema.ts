import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const databaseSchema = appSchema({
  version: 1,
  tables: [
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
      ],
    }),
  ],
});
