
package com.diabetesmonitor

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class FileSaverModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext), ActivityEventListener {

    private var pendingPromise: Promise? = null
    private var pendingSourcePath: String? = null

    init {
        reactContext.addActivityEventListener(this)
    }

    override fun getName() = "FileSaver"

    @ReactMethod
    fun saveFile(
        sourcePath: String,
        fileName: String,
        mimeType: String,
        promise: Promise
    ) {
        if (pendingPromise != null) {
            promise.reject(
                "SAVE_IN_PROGRESS",
                "Другое сохранение уже выполняется"
            )
            return
        }

        val sourceFile = File(sourcePath)

        if (!sourceFile.exists()) {
            promise.reject(
                "FILE_NOT_FOUND",
                "Исходный файл не найден"
            )
            return
        }

        val activity = reactContext.currentActivity

        if (activity == null) {
            promise.reject(
                "NO_ACTIVITY",
                "Активность Android недоступна"
            )
            return
        }

        pendingPromise = promise
        pendingSourcePath = sourceFile.absolutePath

        try {
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mimeType
                putExtra(Intent.EXTRA_TITLE, fileName)
            }

            activity.startActivityForResult(intent, REQUEST_CODE)
        } catch (error: Exception) {
            pendingPromise = null
            pendingSourcePath = null

            promise.reject("SAVE_ERROR", error)
        }
    }

    override fun onActivityResult(
        activity: Activity,
        requestCode: Int,
        resultCode: Int,
        data: Intent?
    ) {
        if (requestCode != REQUEST_CODE) return

        val promise = pendingPromise ?: return
        pendingPromise = null

        val destinationUri: Uri? = data?.data

        if (resultCode != Activity.RESULT_OK || destinationUri == null) {
            pendingSourcePath = null
            promise.resolve(false)
            return
        }

        val sourcePath = pendingSourcePath
        pendingSourcePath = null

        try {
            if (sourcePath == null) {
                throw Exception("Путь к исходному файлу не найден")
            }

            val sourceFile = File(sourcePath)

            if (!sourceFile.exists()) {
                throw Exception("Исходный файл больше не существует")
            }

            reactContext.contentResolver
                .openOutputStream(destinationUri)
                ?.use { output ->
                    sourceFile.inputStream().use { input ->
                        input.copyTo(output)
                    }
                } ?: throw Exception("Не удалось открыть файл для записи")

            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject(
                "COPY_ERROR",
                "Ошибка сохранения файла",
                error
            )
        }
    }

    override fun onNewIntent(intent: Intent) {}

    companion object {
        private const val REQUEST_CODE = 7821
    }
}
