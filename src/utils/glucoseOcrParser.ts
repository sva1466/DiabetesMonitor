export function extractGlucoseValue(text: string): string | null {
  if (!text.trim()) {
    return null;
  }

  // Разделяем распознанный текст на отдельные строки.
  const lines = text.split(/\r?\n/);

  const candidates: string[] = [];

  for (const line of lines) {
    const normalizedLine = line.trim().replace(',', '.');

    // Ищем строку, содержащую только число,
    // например 5.5, 6.4 или 12.3.
    if (/^\d{1,2}\.\d$/.test(normalizedLine)) {
      candidates.push(normalizedLine);
    }
  }

  // Не выбираем значение, если найдено несколько кандидатов.
  if (candidates.length !== 1) {
    return null;
  }

  return candidates[0];
}
