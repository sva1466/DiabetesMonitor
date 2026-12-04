import MlkitOcr from 'rn-mlkit-ocr';

import { extractGlucoseValue } from '../utils/glucoseOcrParser';

export type GlucoseOcrResult = {
  value: string | null;
  recognizedText: string;
};

/**
 * Распознаёт текст на фотографии глюкометра
 * и пытается извлечь из него значение глюкозы.
 *
 * Распознавание выполняется локально на устройстве
 * с помощью Google ML Kit.
 */
export async function recognizeGlucoseFromImage(
  imageUri: string,
): Promise<GlucoseOcrResult> {
  if (!imageUri.trim()) {
    throw new Error('Не указан URI фотографии.');
  }

  const result = await MlkitOcr.recognizeText(imageUri, 'latin');

  const recognizedText = result.text ?? '';

  return {
    value: extractGlucoseValue(recognizedText),
    recognizedText,
  };
}
