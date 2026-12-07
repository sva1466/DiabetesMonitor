import { Model } from '@nozbe/watermelondb';
import { date, field } from '@nozbe/watermelondb/decorators';

export default class GlucosePrediction extends Model {
  static table = 'glucose_predictions';

  // Вероятность гипогликемии через 30–60 минут.
  @field('probability_30_60') probability30_60!: number;

  // Вероятность гипогликемии через 60–120 минут.
  @field('probability_60_120') probability60_120!: number;

  // Вероятность гипогликемии через 120–240 минут.
  @field('probability_120_240') probability120_240!: number;

  // Время выполнения прогноза.
  @date('calculated_at') calculatedAt!: Date;

  // Время последнего измерения, использованного моделью.
  @date('measured_at') measuredAt!: Date;

  // JSON-массив идентификаторов исходных измерений.
  @field('input_measurement_ids') inputMeasurementIds!: string;

  // JSON-снимок исходных измерений и их контекста.
  @field('input_snapshot') inputSnapshot!: string | null;

  // true — демонстрационный прогноз, false — по реальным измерениям.
  @field('is_demo') isDemo!: boolean;

  // Идентификатор пациента.
  @field('patient_id') patientId!: string | null;
}
