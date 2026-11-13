export const MIN_GLUCOSE = 0.1;
export const MAX_GLUCOSE = 45;

// Фильтрация ввода и ограничение количества знаков
export function sanitizeGlucoseInput(text: string): string {
  const sanitized = text.replace(/[^\d.,]/g, '');

  const separatorIndex = sanitized.search(/[.,]/);

  let nextValue: string;

  if (separatorIndex === -1) {
    nextValue = sanitized;
  } else {
    const integerPart = sanitized.slice(0, separatorIndex + 1);

    const fractionalPart = sanitized
      .slice(separatorIndex + 1)
      .replace(/[.,]/g, '')
      .slice(0, 1);

    nextValue = integerPart + fractionalPart;
  }

  const numericValue = Number(nextValue.replace(',', '.'));

  if (Number.isFinite(numericValue) && numericValue > MAX_GLUCOSE) {
    return text;
  }

  return nextValue;
}

// Проверка значения перед сохранением
export function parseGlucoseValue(input: string): number | null {
  const normalizedValue = input.trim().replace(',', '.');

  // Не допускаем больше одного знака после разделителя
  if (!/^\d+(?:\.\d)?$/.test(normalizedValue)) {
    return null;
  }

  const value = Number(normalizedValue);

  if (!Number.isFinite(value) || value < MIN_GLUCOSE || value > MAX_GLUCOSE) {
    return null;
  }

  return value;
}
