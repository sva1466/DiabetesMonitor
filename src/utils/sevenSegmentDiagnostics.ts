type ImageRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
};

type HorizontalSegment = {
  x: number;
  y: number;
  width: number;
  height: number;
  density: number;
  centerX: number;
  kind: 'digit-candidate' | 'small-component';
};

/**
 * Вычисляет порог бинаризации методом Отсу.
 * Пиксели темнее порога считаются тёмными.
 */
function calculateOtsuThreshold(grayscale: Uint8Array): number {
  const histogram = new Array<number>(256).fill(0);

  let totalBrightness = 0;

  for (const brightness of grayscale) {
    histogram[brightness]++;
    totalBrightness += brightness;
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

    const foregroundWeight = grayscale.length - backgroundWeight;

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
 * Находит связанные группы тёмных пикселей.
 * Используется 8-связность.
 */
function findConnectedRegions(
  grayscale: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): ImageRegion[] {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);

  const regions: ImageRegion[] = [];

  for (let start = 0; start < grayscale.length; start++) {
    if (visited[start] || grayscale[start] > threshold) {
      continue;
    }

    let head = 0;
    let tail = 0;

    queue[tail++] = start;
    visited[start] = 1;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let area = 0;

    while (head < tail) {
      const index = queue[head++];

      const x = index % width;
      const y = Math.floor(index / width);

      area++;

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) {
            continue;
          }

          const nx = x + dx;
          const ny = y + dy;

          if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
            continue;
          }

          const neighborIndex = ny * width + nx;

          if (visited[neighborIndex] || grayscale[neighborIndex] > threshold) {
            continue;
          }

          visited[neighborIndex] = 1;
          queue[tail++] = neighborIndex;
        }
      }
    }

    if (area < Math.max(8, width * height * 0.0001)) {
      continue;
    }

    regions.push({
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      area,
    });
  }

  return regions.sort((a, b) => b.area - a.area);
}

/**
 * Создаёт уменьшенное ASCII-представление изображения.
 *
 * # — тёмные пиксели.
 * . — светлые пиксели.
 */
function createAsciiPreview(
  grayscale: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): string {
  const columns = 64;
  const rows = 32;

  const cellWidth = width / columns;
  const cellHeight = height / rows;

  const lines: string[] = [];

  for (let row = 0; row < rows; row++) {
    let line = '';

    for (let column = 0; column < columns; column++) {
      const xStart = Math.floor(column * cellWidth);
      const xEnd = Math.min(width, Math.ceil((column + 1) * cellWidth));

      const yStart = Math.floor(row * cellHeight);
      const yEnd = Math.min(height, Math.ceil((row + 1) * cellHeight));

      let darkPixels = 0;
      let totalPixels = 0;

      for (let y = yStart; y < yEnd; y++) {
        for (let x = xStart; x < xEnd; x++) {
          if (grayscale[y * width + x] <= threshold) {
            darkPixels++;
          }

          totalPixels++;
        }
      }

      const darkRatio = totalPixels === 0 ? 0 : darkPixels / totalPixels;

      line += darkRatio >= 0.25 ? '#' : '.';
    }

    lines.push(line);
  }

  return lines.join('\n');
}

/**
 * Создаёт вертикальную проекцию с разрешением 64 столбца.
 * Используется для диагностического вывода.
 */
function createVerticalProjection(
  grayscale: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): number[] {
  const bins = 64;
  const projection: number[] = [];

  for (let bin = 0; bin < bins; bin++) {
    const xStart = Math.floor((bin * width) / bins);

    const xEnd = Math.max(xStart + 1, Math.floor(((bin + 1) * width) / bins));

    let darkPixels = 0;
    let totalPixels = 0;

    for (let x = xStart; x < xEnd && x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (grayscale[y * width + x] <= threshold) {
          darkPixels++;
        }

        totalPixels++;
      }
    }

    const percentage = totalPixels === 0 ? 0 : (darkPixels / totalPixels) * 100;

    projection.push(Number(percentage.toFixed(1)));
  }

  return projection;
}

/**
 * Строит вертикальную проекцию с точностью до одного пикселя.
 *
 * Для каждого столбца рассчитывается процент тёмных пикселей.
 */
function createDetailedVerticalProjection(
  grayscale: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): Float32Array {
  const projection = new Float32Array(width);

  for (let x = 0; x < width; x++) {
    let darkPixels = 0;

    for (let y = 0; y < height; y++) {
      if (grayscale[y * width + x] <= threshold) {
        darkPixels++;
      }
    }

    projection[x] = (darkPixels / height) * 100;
  }

  return projection;
}

/**
 * Сглаживает вертикальную проекцию.
 * Это помогает игнорировать одиночные шумовые столбцы.
 */
function smoothProjection(
  projection: Float32Array,
  radius: number,
): Float32Array {
  const smoothed = new Float32Array(projection.length);

  for (let x = 0; x < projection.length; x++) {
    let sum = 0;
    let count = 0;

    for (let offset = -radius; offset <= radius; offset++) {
      const currentX = x + offset;

      if (currentX < 0 || currentX >= projection.length) {
        continue;
      }

      sum += projection[currentX];
      count++;
    }

    smoothed[x] = count > 0 ? sum / count : 0;
  }

  return smoothed;
}

/**
 * Находит отдельные горизонтальные области изображения.
 *
 * Низкая плотность тёмных пикселей означает возможную
 * границу между символами.
 *
 * Высота области используется для предварительного
 * разделения цифр и маленьких компонентов.
 */
function findHorizontalSegments(
  grayscale: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): HorizontalSegment[] {
  const projection = createDetailedVerticalProjection(
    grayscale,
    width,
    height,
    threshold,
  );

  const smoothed = smoothProjection(projection, 2);

  let maxDensity = 0;

  for (const value of smoothed) {
    maxDensity = Math.max(maxDensity, value);
  }

  if (maxDensity === 0) {
    return [];
  }

  // Экспериментальный адаптивный порог.
  const gapThreshold = Math.max(1.5, maxDensity * 0.12);

  console.log(
    '[SevenSegmentDiagnostics] Порог разделения:',
    Number(gapThreshold.toFixed(2)),
  );

  // Находим границы активной области.
  let firstActive = -1;
  let lastActive = -1;

  for (let x = 0; x < width; x++) {
    if (smoothed[x] > gapThreshold) {
      if (firstActive === -1) {
        firstActive = x;
      }

      lastActive = x;
    }
  }

  if (firstActive === -1 || lastActive === -1) {
    return [];
  }

  const segments: HorizontalSegment[] = [];

  let segmentStart = -1;

  for (let x = firstActive; x <= lastActive + 1; x++) {
    const isActive = x <= lastActive && smoothed[x] > gapThreshold;

    if (isActive && segmentStart === -1) {
      segmentStart = x;
    }

    if (!isActive && segmentStart !== -1) {
      const segmentEnd = x - 1;
      const segmentWidth = segmentEnd - segmentStart + 1;

      // Отбрасываем слишком узкие участки.
      if (segmentWidth >= Math.max(3, width * 0.012)) {
        let minY = height;
        let maxY = -1;
        let darkPixelCount = 0;

        for (let currentX = segmentStart; currentX <= segmentEnd; currentX++) {
          for (let y = 0; y < height; y++) {
            if (grayscale[y * width + currentX] <= threshold) {
              minY = Math.min(minY, y);
              maxY = Math.max(maxY, y);
              darkPixelCount++;
            }
          }
        }

        if (maxY >= minY) {
          const segmentHeight = maxY - minY + 1;

          const density =
            (darkPixelCount / (segmentWidth * segmentHeight)) * 100;

          segments.push({
            x: segmentStart,
            y: minY,
            width: segmentWidth,
            height: segmentHeight,
            density: Number(density.toFixed(1)),
            centerX: Math.round(segmentStart + segmentWidth / 2),
            kind: 'digit-candidate',
          });
        }
      }

      segmentStart = -1;
    }
  }

  return segments;
}

/**
 * Основная диагностическая функция.
 */
export function diagnoseSevenSegmentImage(
  grayscale: Uint8Array,
  width: number,
  height: number,
): void {
  if (width <= 0 || height <= 0 || grayscale.length !== width * height) {
    throw new Error('Некорректные размеры изображения.');
  }

  // 1. Определяем порог бинаризации.
  const threshold = calculateOtsuThreshold(grayscale);

  // 2. Находим связанные области.
  const regions = findConnectedRegions(grayscale, width, height, threshold);

  // 3. Строим диагностическую вертикальную проекцию.
  const verticalProjection = createVerticalProjection(
    grayscale,
    width,
    height,
    threshold,
  );

  // 4. Ищем отдельные горизонтальные области.
  const horizontalSegments = findHorizontalSegments(
    grayscale,
    width,
    height,
    threshold,
  );

  // 5. Разделяем кандидатов на цифры и маленькие компоненты.
  const digitCandidates = horizontalSegments.filter(
    segment => segment.kind === 'digit-candidate',
  );

  const smallComponents = horizontalSegments.filter(
    segment => segment.kind === 'small-component',
  );

  // 6. Выводим диагностику.
  console.log('[SevenSegmentDiagnostics] Параметры:', {
    width,
    height,
    threshold,
  });

  console.log(
    '[SevenSegmentDiagnostics] Все связанные области:',
    regions.length,
    regions,
  );

  console.log(
    '[SevenSegmentDiagnostics] Вертикальная проекция:',
    verticalProjection,
  );

  console.log(
    '[SevenSegmentDiagnostics] Найденные горизонтальные сегменты:',
    horizontalSegments,
  );

  console.log(
    '[SevenSegmentDiagnostics] Предполагаемые цифры:',
    digitCandidates,
  );

  console.log(
    '[SevenSegmentDiagnostics] Маленькие компоненты (возможные точки):',
    smallComponents,
  );

  console.log(
    '[SevenSegmentDiagnostics] ASCII изображение:\n' +
      createAsciiPreview(grayscale, width, height, threshold),
  );
}
