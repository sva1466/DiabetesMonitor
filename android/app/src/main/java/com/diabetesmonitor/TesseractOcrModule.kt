package com.diabetesmonitor

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

class TesseractOcrModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context) {

    override fun getName(): String = "TesseractOcr"

    @ReactMethod
    fun recognize(imageUri: String, promise: Promise) {
        Thread {
            try {
                if (imageUri.isBlank()) {
                    throw IllegalArgumentException("Не указан URI изображения.")
                }

                val originalBitmap = loadBitmap(imageUri)
                val processedBitmap = preprocessImage(originalBitmap)

                if (processedBitmap !== originalBitmap) {
                    originalBitmap.recycle()
                }

                val tess = TessBaseAPI()

                try {
                    val dataPath = prepareTessData()

                    val initialized = tess.init(
                        dataPath,
                        "7seg",
                        TessBaseAPI.OEM_LSTM_ONLY
                    )

                    if (!initialized) {
                        throw IllegalStateException(
                            "Не удалось инициализировать Tesseract. " +
                            "Проверь файл 7seg.traineddata."
                        )
                    }

                    // PSM 8 — распознавание одного слова.
                    tess.setPageSegMode(
                        TessBaseAPI.PageSegMode.PSM_SINGLE_WORD
                    )

                    tess.setImage(processedBitmap)

                    val recognizedText = tess.getUTF8Text() ?: ""

                    promise.resolve(recognizedText)

                } finally {
                    tess.recycle()
                    processedBitmap.recycle()
                }

            } catch (error: Exception) {
                promise.reject(
                    "E_TESSERACT_OCR",
                    error.message ?: "Ошибка распознавания изображения.",
                    error
                )
            }
        }.start()
    }

    /**
     * Копирует модель из assets во внутреннюю папку приложения.
     *
     * Итоговый путь:
     * files/tesseract/tessdata/7seg.traineddata
     */
    private fun prepareTessData(): String {
        val dataDirectory = File(context.filesDir, "tesseract")
        val tessDataDirectory = File(dataDirectory, "tessdata")
        val modelFile = File(tessDataDirectory, "7seg.traineddata")

        if (!modelFile.exists()) {
            tessDataDirectory.mkdirs()

            context.assets.open("tessdata/7seg.traineddata").use { input ->
                FileOutputStream(modelFile).use { output ->
                    input.copyTo(output)
                }
            }
        }

        return dataDirectory.absolutePath
    }

    /**
     * Загружает изображение по file:// URI,
     * абсолютному пути или content:// URI.
     */
    private fun loadBitmap(imageUri: String): Bitmap {
        val uri = Uri.parse(imageUri)

        val input = when (uri.scheme) {
            "content" -> {
                context.contentResolver.openInputStream(uri)
                    ?: throw IllegalArgumentException(
                        "Не удалось открыть изображение."
                    )
            }

            "file" -> {
                FileInputStream(
                    File(
                        uri.path ?: throw IllegalArgumentException(
                            "Некорректный путь к изображению."
                        )
                    )
                )
            }

            else -> {
                FileInputStream(File(imageUri))
            }
        }

        return input.use {
            BitmapFactory.decodeStream(it)
                ?: throw IllegalArgumentException(
                    "Не удалось декодировать изображение."
                )
        }
    }

    /**
     * Подготовка изображения:
     * 1. Оттенки серого.
     * 2. Увеличение в 2 раза.
     * 3. Контраст 2.0.
     * 4. Резкость 2.0.
     *
     * Порядок соответствует экспериментальному baseline.
     */
    private fun preprocessImage(source: Bitmap): Bitmap {
        val width = source.width
        val height = source.height

        // 1. Grayscale.
        val sourcePixels = IntArray(width * height)
        source.getPixels(
            sourcePixels, 0, width, 0, 0, width, height
        )

        val grayPixels = IntArray(sourcePixels.size)

        for (i in sourcePixels.indices) {
            val pixel = sourcePixels[i]

            val gray = (
                0.299 * Color.red(pixel) +
                0.587 * Color.green(pixel) +
                0.114 * Color.blue(pixel)
            ).toInt().coerceIn(0, 255)

            grayPixels[i] = Color.rgb(gray, gray, gray)
        }

        val grayscale = Bitmap.createBitmap(
            grayPixels,
            width,
            height,
            Bitmap.Config.ARGB_8888
        )

        // 2. Upscale 2x.
        // Android использует bilinear filtering, а не PIL Lanczos.
        val scaled = Bitmap.createScaledBitmap(
            grayscale,
            width * 2,
            height * 2,
            true
        )

        grayscale.recycle()

        // 3. Contrast 2.0.
        val scaledWidth = scaled.width
        val scaledHeight = scaled.height
        val pixels = IntArray(scaledWidth * scaledHeight)

        scaled.getPixels(
            pixels,
            0,
            scaledWidth,
            0,
            0,
            scaledWidth,
            scaledHeight
        )

        val mean = pixels.sumOf {
            Color.red(it).toLong()
        }.toDouble() / pixels.size

        val contrasted = IntArray(pixels.size)

        for (i in pixels.indices) {
            val value = Color.red(pixels[i])
            val adjusted = (
                mean + (value - mean) * 2.0
            ).toInt().coerceIn(0, 255)

            contrasted[i] = adjusted
        }

        // 4. Sharpness 2.0.
        // Используем сглаживающий фильтр и усиление деталей.
        val sharpened = IntArray(contrasted.size)

        for (y in 0 until scaledHeight) {
            for (x in 0 until scaledWidth) {
                val index = y * scaledWidth + x
                val center = contrasted[index]

                var sum = center * 5

                for (dy in -1..1) {
                    for (dx in -1..1) {
                        if (dx == 0 && dy == 0) continue

                        val nx = (x + dx).coerceIn(0, scaledWidth - 1)
                        val ny = (y + dy).coerceIn(0, scaledHeight - 1)

                        sum += contrasted[ny * scaledWidth + nx]
                    }
                }

                val blurred = sum / 13.0
                val sharp = (
                    center * 2.0 - blurred
                ).toInt().coerceIn(0, 255)

                sharpened[index] = Color.rgb(sharp, sharp, sharp)
            }
        }

        scaled.recycle()

        return Bitmap.createBitmap(
            sharpened,
            scaledWidth,
            scaledHeight,
            Bitmap.Config.ARGB_8888
        )
    }
}