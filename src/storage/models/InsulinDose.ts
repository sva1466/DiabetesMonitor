import { Model } from '@nozbe/watermelondb';
import { date, field } from '@nozbe/watermelondb/decorators';

export default class InsulinDose extends Model {
  static table = 'insulin_doses';

  @field('units') units!: number;

  @field('insulin_type') insulinType!: string;

  @date('injected_at') injectedAt!: Date;

  @field('measurement_id') measurementId!: string | null;

  @field('patient_id') patientId!: string | null;
}
