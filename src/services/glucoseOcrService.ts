import { NativeModules } from 'react-native';

import { extractGlucoseValue } from '../utils/glucoseOcrParser';

export type GlucoseOcrResult = {
  value: string | null;
  recognizedText: string;
};

type TesseractOcrNativeModule = {
  recognize(imageUri: string): Promise<string>;
};

const TesseractOcr = NativeModules.TesseractOcr as
  | TesseractOcrNativeModule
  | undefined;

/**
 * Распознаёт показание глюкометра с помощью Tesseract.
 *
 * Изображение передаётся в нативный Android-модуль,
 * который выполняет предварительную обработку и OCR.
 */
export async function recognizeGlucoseFromImage(
  imageUri: string,
): Promise<GlucoseOcrResult> {
  if (!imageUri.trim()) {
    throw new Error('Не указан URI фотографии.');
  }

  if (!TesseractOcr) {
    throw new Error(
      'Модуль Tesseract OCR недоступен. Пересобери Android-приложение.',
    );
  }

  const recognizedText = await TesseractOcr.recognize(imageUri);

  return {
    value: extractGlucoseValue(recognizedText),
    recognizedText,
  };
}
