import { processGlucoseImage } from './glucoseImageProcessor';

/**
 * Автоматически определяет порог яркости методом Отсу.
 */
function calculateOtsuThreshold(grayscale: Uint8Array): number {
  const histogram = new Array<number>(256).fill(0);

  for (const brightness of grayscale) {
    histogram[brightness]++;
  }

  const totalPixels = grayscale.length;

  let totalBrightness = 0;

  for (let i = 0; i < 256; i++) {
    totalBrightness += i * histogram[i];
  }

  let backgroundWeight = 0;
  let backgroundBrightness = 0;
  let maxVariance = 0;
  let threshold = 0;

  for (let i = 0; i < 256; i++) {
    backgroundWeight += histogram[i];

    if (backgroundWeight === 0) {
      continue;
    }

    const foregroundWeight = totalPixels - backgroundWeight;

    if (foregroundWeight === 0) {
      break;
    }

    backgroundBrightness += i * histogram[i];

    const backgroundMean = backgroundBrightness / backgroundWeight;

    const foregroundMean =
      (totalBrightness - backgroundBrightness) / foregroundWeight;

    const variance =
      backgroundWeight *
      foregroundWeight *
      (backgroundMean - foregroundMean) ** 2;

    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = i;
    }
  }

  return threshold;
}

export async function testGlucoseImageProcessor(
  imageUri: string,
): Promise<void> {
  try {
    console.log('[ImageProcessor] Начало обработки');

    const result = await processGlucoseImage(imageUri);

    console.log('[ImageProcessor] Размеры:', {
      width: result.width,
      height: result.height,
      pixelCount: result.grayscale.length,
    });

    console.log('[ImageProcessor] Яркость:', result.stats);

    const threshold = calculateOtsuThreshold(result.grayscale);

    let darkPixels = 0;
    let lightPixels = 0;

    let minX = result.width;
    let minY = result.height;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < result.height; y++) {
      for (let x = 0; x < result.width; x++) {
        const index = y * result.width + x;
        const brightness = result.grayscale[index];

        if (brightness <= threshold) {
          darkPixels++;

          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        } else {
          lightPixels++;
        }
      }
    }

    console.log('[ImageProcessor] Бинаризация:', {
      threshold,
      darkPixels,
      lightPixels,
      darkPercentage:
        ((darkPixels / result.grayscale.length) * 100).toFixed(2) + '%',
      lightPercentage:
        ((lightPixels / result.grayscale.length) * 100).toFixed(2) + '%',
    });

    console.log('[ImageProcessor] Границы тёмных пикселей:', {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    });

    console.log(
      '[ImageProcessor] Первые 20 пикселей:',
      Array.from(result.grayscale.slice(0, 20)),
    );

    console.log('[ImageProcessor] Обработка завершена');
  } catch (error) {
    console.error('[ImageProcessor] Ошибка:', error);
  }
}
