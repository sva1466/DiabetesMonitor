import { Model } from '@nozbe/watermelondb';
import { date, field } from '@nozbe/watermelondb/decorators';

export default class Meal extends Model {
  static table = 'meals';

  @field('carbs_grams') carbsGrams!: number | null;

  @field('bread_units') breadUnits!: number | null;

  @date('eaten_at') eatenAt!: Date;

  @field('measurement_id') measurementId!: string | null;

  @field('patient_id') patientId!: string | null;
}
