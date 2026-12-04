import { Model } from '@nozbe/watermelondb';
import { date, field } from '@nozbe/watermelondb/decorators';

export default class GlucoseMeasurement extends Model {
  static table = 'glucose_measurements';

  // Значение глюкозы в ммоль/л
  @field('value') value!: number;

  // Дата и время измерения
  @date('measured_at') measuredAt!: Date;

  // Контекст измерения
  @field('tag') tag!: string | null;

  // Источник получения показания
  @field('source') source!: string | null;

  @field('patient_id') patientId!: string | null;
}
