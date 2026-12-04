/**
 * Декодер семисегментных цифр.
 *
 * На вход получает бинаризуемую область одной цифры
 * из изображения дисплея Gmate Life.
 */

export type SegmentName = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

export type DigitBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DecoderOptions = {
  // Порог яркости. Если не задан, вычисляется автоматически
  // по переданному фрагменту цифры.
  threshold?: number;

  // Как выглядят активные сегменты.
  polarity?: 'dark' | 'light';

  // Минимальная доля активных пикселей для включения сегмента.
  minActiveRatio?: number;
};

export type SegmentResult = {
  active: boolean;
  activeRatio: number;
};

export type DigitDecodeResult = {
  digit: number | null;
  pattern: string;
  confidence: number;
  segments: Record<SegmentName, SegmentResult>;
};

// Порядок сегментов: a, b, c, d, e, f, g.
const DIGIT_PATTERNS: Record<string, number> = {
  '1111110': 0,
  '0110000': 1,
  '1101101': 2,
  '1111001': 3,
  '0110011': 4,
  '1011011': 5,
  '1011111': 6,
  '1110000': 7,
  '1111111': 8,
  '1111011': 9,
};

// Геометрия семисегментного индикатора.
// Координаты задаются относительно размеров цифры
// и выражаются в диапазоне от 0 до 1.
const SEGMENT_REGIONS: Record<
  SegmentName,
  { x1: number; x2: number; y1: number; y2: number }
> = {
  // Верхний горизонтальный сегмент.
  a: { x1: 0.25, x2: 0.75, y1: 0.06, y2: 0.2 },

  // Верхний правый вертикальный.
  b: { x1: 0.8, x2: 0.94, y1: 0.17, y2: 0.4 },

  // Нижний правый вертикальный.
  c: { x1: 0.8, x2: 0.94, y1: 0.6, y2: 0.83 },

  // Нижний горизонтальный.
  d: { x1: 0.25, x2: 0.75, y1: 0.8, y2: 0.94 },

  // Нижний левый вертикальный.
  e: { x1: 0.06, x2: 0.2, y1: 0.6, y2: 0.83 },

  // Верхний левый вертикальный.
  f: { x1: 0.06, x2: 0.2, y1: 0.17, y2: 0.4 },

  // Средний горизонтальный.
  g: { x1: 0.25, x2: 0.75, y1: 0.43, y2: 0.57 },
};

/**
 * Вычисляет порог яркости методом Отсу.
 */
function calculateOtsuThreshold(
  grayscale: Uint8Array,
  bounds: DigitBounds,
  imageWidth: number,
): number {
  const histogram = new Array<number>(256).fill(0);

  let totalPixels = 0;
  let totalBrightness = 0;

  const xStart = Math.max(0, Math.floor(bounds.x));
  const yStart = Math.max(0, Math.floor(bounds.y));

  const xEnd = Math.min(imageWidth, Math.ceil(bounds.x + bounds.width));

  const yEnd = Math.ceil(bounds.y + bounds.height);

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const brightness = grayscale[y * imageWidth + x];

      if (brightness === undefined) {
        continue;
      }

      histogram[brightness]++;
      totalBrightness += brightness;
      totalPixels++;
    }
  }

  if (totalPixels === 0) {
    throw new Error('Область цифры не содержит пикселей.');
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

/**
 * Измеряет долю активных пикселей в одном сегменте.
 */
function measureSegment(
  grayscale: Uint8Array,
  imageWidth: number,
  imageHeight: number,
  bounds: DigitBounds,
  region: {
    x1: number;
    x2: number;
    y1: number;
    y2: number;
  },
  threshold: number,
  polarity: 'dark' | 'light',
): number {
  const xStart = Math.max(0, Math.floor(bounds.x + bounds.width * region.x1));

  const xEnd = Math.min(
    imageWidth,
    Math.ceil(bounds.x + bounds.width * region.x2),
  );

  const yStart = Math.max(0, Math.floor(bounds.y + bounds.height * region.y1));

  const yEnd = Math.min(
    imageHeight,
    Math.ceil(bounds.y + bounds.height * region.y2),
  );

  let activePixels = 0;
  let totalPixels = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const brightness = grayscale[y * imageWidth + x];

      if (brightness === undefined) {
        continue;
      }

      const isActive =
        polarity === 'dark' ? brightness <= threshold : brightness > threshold;

      if (isActive) {
        activePixels++;
      }

      totalPixels++;
    }
  }

  return totalPixels === 0 ? 0 : activePixels / totalPixels;
}

/**
 * Распознаёт одну семисегментную цифру.
 */
export function decodeSevenSegmentDigit(
  grayscale: Uint8Array,
  imageWidth: number,
  imageHeight: number,
  bounds: DigitBounds,
  options: DecoderOptions = {},
): DigitDecodeResult {
  if (
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    grayscale.length !== imageWidth * imageHeight
  ) {
    throw new Error('Некорректные размеры изображения.');
  }

  if (
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    bounds.x < 0 ||
    bounds.y < 0 ||
    bounds.x + bounds.width > imageWidth ||
    bounds.y + bounds.height > imageHeight
  ) {
    throw new Error('Область цифры выходит за границы изображения.');
  }

  const threshold =
    options.threshold ?? calculateOtsuThreshold(grayscale, bounds, imageWidth);

  const polarity = options.polarity ?? 'dark';
  const minActiveRatio = options.minActiveRatio ?? 0.35;

  const segmentNames: SegmentName[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  const segments = {} as Record<SegmentName, SegmentResult>;

  let pattern = '';
  let totalConfidence = 0;

  for (const name of segmentNames) {
    const activeRatio = measureSegment(
      grayscale,
      imageWidth,
      imageHeight,
      bounds,
      SEGMENT_REGIONS[name],
      threshold,
      polarity,
    );

    const active = activeRatio >= minActiveRatio;

    segments[name] = {
      active,
      activeRatio,
    };

    pattern += active ? '1' : '0';

    // Учитываем, насколько уверенно значение находится
    // выше или ниже порога активности.
    totalConfidence += Math.min(
      1,
      Math.abs(activeRatio - minActiveRatio) /
        Math.max(minActiveRatio, 1 - minActiveRatio),
    );
  }

  return {
    digit: DIGIT_PATTERNS[pattern] ?? null,
    pattern,
    confidence: totalConfidence / 7,
    segments,
  };
}
