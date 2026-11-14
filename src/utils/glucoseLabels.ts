import type { GlucoseMeasurementTag } from '../services/glucoseService';

export function getGlucoseTagLabel(tag: GlucoseMeasurementTag | null): string {
  switch (tag) {
    case 'before_meal':
      return 'До еды';

    case 'after_meal':
      return 'После еды';

    case 'before_sleep':
      return 'Перед сном';

    default:
      return 'Контекст не указан';
  }
}
