import {
  decodeSevenSegmentDigit,
  type DigitBounds,
  type SegmentName,
} from './sevenSegmentDecoder';

// Размер искусственного изображения.
const IMAGE_WIDTH = 120;
const IMAGE_HEIGHT = 180;

// Область, в которой находится цифра.
const DIGIT_BOUNDS: DigitBounds = {
  x: 10,
  y: 10,
  width: 100,
  height: 160,
};

// Геометрия сегментов должна совпадать
// с геометрией в sevenSegmentDecoder.ts.
const SEGMENTS: Record<
  SegmentName,
  { x1: number; x2: number; y1: number; y2: number }
> = {
  a: { x1: 0.25, x2: 0.75, y1: 0.06, y2: 0.2 },
  b: { x1: 0.8, x2: 0.94, y1: 0.17, y2: 0.4 },
  c: { x1: 0.8, x2: 0.94, y1: 0.6, y2: 0.83 },
  d: { x1: 0.25, x2: 0.75, y1: 0.8, y2: 0.94 },
  e: { x1: 0.06, x2: 0.2, y1: 0.6, y2: 0.83 },
  f: { x1: 0.06, x2: 0.2, y1: 0.17, y2: 0.4 },
  g: { x1: 0.25, x2: 0.75, y1: 0.43, y2: 0.57 },
};

// Правильные комбинации сегментов для цифр.
const EXPECTED_PATTERNS: Record<number, string> = {
  0: '1111110',
  1: '0110000',
  2: '1101101',
  3: '1111001',
  4: '0110011',
  5: '1011011',
  6: '1011111',
  7: '1110000',
  8: '1111111',
  9: '1111011',
};

/**
 * Создаёт искусственное изображение цифры.
 *
 * Фон светлый (220), активные сегменты тёмные (30).
 */
function createSyntheticDigit(digit: number): Uint8Array {
  const pixels = new Uint8Array(IMAGE_WIDTH * IMAGE_HEIGHT);

  pixels.fill(220);

  const pattern = EXPECTED_PATTERNS[digit];

  const segmentNames: SegmentName[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  for (let i = 0; i < segmentNames.length; i++) {
    if (pattern[i] !== '1') {
      continue;
    }

    const region = SEGMENTS[segmentNames[i]];

    const xStart = Math.floor(DIGIT_BOUNDS.x + DIGIT_BOUNDS.width * region.x1);

    const xEnd = Math.ceil(DIGIT_BOUNDS.x + DIGIT_BOUNDS.width * region.x2);

    const yStart = Math.floor(DIGIT_BOUNDS.y + DIGIT_BOUNDS.height * region.y1);

    const yEnd = Math.ceil(DIGIT_BOUNDS.y + DIGIT_BOUNDS.height * region.y2);

    for (let y = yStart; y < yEnd; y++) {
      for (let x = xStart; x < xEnd; x++) {
        pixels[y * IMAGE_WIDTH + x] = 30;
      }
    }
  }

  return pixels;
}

/**
 * Проверяет распознавание всех десяти цифр.
 */
export function testSevenSegmentDecoder(): void {
  console.log('[SevenSegmentTest] Начало тестирования');

  let successful = 0;
  let failed = 0;

  for (let digit = 0; digit <= 9; digit++) {
    const image = createSyntheticDigit(digit);

    const result = decodeSevenSegmentDigit(
      image,
      IMAGE_WIDTH,
      IMAGE_HEIGHT,
      DIGIT_BOUNDS,
      {
        threshold: 100,
        polarity: 'dark',
        minActiveRatio: 0.35,
      },
    );

    const passed = result.digit === digit;

    if (passed) {
      successful++;
    } else {
      failed++;
    }

    console.log(`[SevenSegmentTest] Цифра ${digit}:`, {
      expected: digit,
      actual: result.digit,
      expectedPattern: EXPECTED_PATTERNS[digit],
      actualPattern: result.pattern,
      confidence: result.confidence.toFixed(3),
      passed,
    });
  }

  console.log('[SevenSegmentTest] Итог:', {
    successful,
    failed,
    total: successful + failed,
  });
}
