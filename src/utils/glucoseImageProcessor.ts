import { AlphaType, ColorType, Skia } from 'react-native-skia';

export type GlucoseImageStats = {
  minBrightness: number;
  maxBrightness: number;
  averageBrightness: number;
  contrast: number;
};

export type GlucoseImageData = {
  width: number;
  height: number;
  grayscale: Uint8Array;
  stats: GlucoseImageStats;
};

/**
 * Загружает изображение и преобразует его пиксели
 * в оттенки серого.
 *
 * Все вычисления выполняются локально на устройстве.
 */
export async function processGlucoseImage(
  imageUri: string,
): Promise<GlucoseImageData> {
  if (!imageUri.trim()) {
    throw new Error('Не указан URI изображения.');
  }

  // Загружаем исходные данные изображения.
  const encodedImage = await Skia.Data.fromURI(imageUri);

  // Декодируем изображение.
  const image = Skia.Image.MakeImageFromEncoded(encodedImage);

  if (!image) {
    throw new Error('Не удалось декодировать изображение.');
  }

  const width = image.width();
  const height = image.height();

  if (width <= 0 || height <= 0) {
    throw new Error('Изображение имеет некорректные размеры.');
  }

  // Получаем пиксели в формате RGBA.
  const pixels = image.readPixels(0, 0, {
    width,
    height,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });

  if (!pixels) {
    throw new Error('Не удалось прочитать пиксели изображения.');
  }

  const expectedLength = width * height * 4;

  if (pixels.length !== expectedLength) {
    throw new Error(
      'Количество полученных пикселей не соответствует размерам изображения.',
    );
  }

  const grayscale = new Uint8Array(width * height);

  let minBrightness = 255;
  let maxBrightness = 0;
  let totalBrightness = 0;

  // Преобразуем каждый пиксель в оттенок серого.
  for (let i = 0; i < width * height; i++) {
    const pixelIndex = i * 4;

    const red = pixels[pixelIndex];
    const green = pixels[pixelIndex + 1];
    const blue = pixels[pixelIndex + 2];

    // Формула яркости с учётом чувствительности глаза
    // к разным цветам.
    const brightness = Math.round(0.299 * red + 0.587 * green + 0.114 * blue);

    grayscale[i] = brightness;

    minBrightness = Math.min(minBrightness, brightness);
    maxBrightness = Math.max(maxBrightness, brightness);
    totalBrightness += brightness;
  }

  const averageBrightness = totalBrightness / grayscale.length;

  return {
    width,
    height,
    grayscale,
    stats: {
      minBrightness,
      maxBrightness,
      averageBrightness,
      contrast: maxBrightness - minBrightness,
    },
  };
}
