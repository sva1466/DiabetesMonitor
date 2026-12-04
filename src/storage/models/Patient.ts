import { Model } from '@nozbe/watermelondb';
import { field } from '@nozbe/watermelondb/decorators';

export default class Patient extends Model {
  static table = 'patients';

  @field('target_min') targetMin!: number | null;

  @field('target_max') targetMax!: number | null;

  @field('alarm_threshold') alarmThreshold!: number | null;
}
