import {
  ActivityIndicator,
  Alert,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text as RNText,
  PermissionsAndroid,
} from 'react-native';
import { useRef, useState, useEffect } from 'react';
import { ChevronDown, Camera } from 'lucide-react-native';
import ImagePicker from 'react-native-image-crop-picker';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { Button, Card, Input, Text, Badge } from '../components/ui';

import {
  saveGlucoseMeasurement,
  type GlucoseMeasurementTag,
  type GlucoseMeasurementSource,
  type InsulinType,
} from '../services/glucoseService';

import { recognizeGlucoseFromImage } from '../services/glucoseOcrService';
import { processGlucoseImage } from '../utils/glucoseImageProcessor';
import { diagnoseSevenSegmentImage } from '../utils/sevenSegmentDiagnostics';

import {
  MAX_GLUCOSE,
  MIN_GLUCOSE,
  parseGlucoseValue,
  sanitizeGlucoseInput,
} from '../utils/glucoseValidation';

type Props = NativeStackScreenProps<RootStackParamList, 'AddGlucose'>;

// false — съёмка камерой.
// true — выбор готового фото из галереи (удобно для тестов на эмуляторе).
const USE_GALLERY_FOR_TESTING = true;

// true — при неудаче показывать сырой текст ML Kit (только для диагностики).
// Перед сдачей работы установить false.
const SHOW_OCR_DEBUG_TEXT = false;

const TAG_OPTIONS: {
  label: string;
  value: GlucoseMeasurementTag;
}[] = [
  { label: 'До еды', value: 'before_meal' },
  { label: 'После еды', value: 'after_meal' },
  { label: 'Перед сном', value: 'before_sleep' },
];

const INSULIN_OPTIONS: {
  label: string;
  value: InsulinType;
}[] = [
  { label: 'Короткий', value: 'short' },
  { label: 'Пролонгированный', value: 'prolonged' },
];

// Разрешаем вводить положительные числа с точкой или запятой.
function sanitizeNumericInput(value: string): string {
  const normalized = value.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');

  if (parts.length > 2) {
    return `${parts[0]}.${parts.slice(1).join('')}`;
  }

  return normalized;
}

function parseOptionalNumber(value: string): number | null {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

// Запрашиваем разрешение на использование камеры Android.
async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const permission = PermissionsAndroid.PERMISSIONS.CAMERA;

  const hasPermission = await PermissionsAndroid.check(permission);

  if (hasPermission) {
    return true;
  }

  const result = await PermissionsAndroid.request(permission, {
    title: 'Доступ к камере',
    message:
      'Камера необходима для фотографирования экрана глюкометра и распознавания уровня глюкозы.',
    buttonPositive: 'Разрешить',
    buttonNegative: 'Отмена',
  });

  return result === PermissionsAndroid.RESULTS.GRANTED;
}

// Проверяем, отменил ли пользователь выбор фотографии или обрезку.
function isPickerCancelled(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return error.code === 'E_PICKER_CANCELLED';
  }

  return false;
}

// Сообщение об ошибке библиотеки камеры и обрезки.
function getPickerErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;

    if (code === 'E_PERMISSION_MISSING') {
      return 'Нет доступа к камере. Разрешите доступ в настройках телефона или введите значение вручную.';
    }

    if (code === 'E_CAMERA_IS_NOT_AVAILABLE') {
      return 'Камера недоступна. Введите значение вручную.';
    }
  }

  return 'Не удалось получить или обрезать фотографию. Введите значение вручную.';
}

// Универсальный переключатель для вариантов выбора.
type OptionSelectorProps<T extends string> = {
  options: { label: string; value: T }[];
  selectedValue: T | null;
  onSelect: (value: T) => void;
  onDeselect?: () => void;
};

function OptionSelector<T extends string>({
  options,
  selectedValue,
  onSelect,
  onDeselect,
}: OptionSelectorProps<T>) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map(option => {
        const isSelected = selectedValue === option.value;

        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (isSelected && onDeselect) {
                onDeselect();
              } else {
                onSelect(option.value);
              }
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            className={`rounded-lg border px-4 py-3 ${
              isSelected
                ? 'border-primary bg-primary'
                : 'border-border bg-surface'
            }`}
          >
            <RNText
              className={`text-sm font-semibold ${
                isSelected ? 'text-white' : 'text-text'
              }`}
            >
              {option.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

function AddGlucoseScreen({ navigation }: Props) {
  const [glucoseValue, setGlucoseValue] = useState('');

  const [selectedTag, setSelectedTag] = useState<GlucoseMeasurementTag | null>(
    null,
  );

  const [breadUnits, setBreadUnits] = useState('');
  const [insulinUnits, setInsulinUnits] = useState('');
  const [insulinType, setInsulinType] = useState<InsulinType | null>(null);

  // Управляет отображением дополнительных полей.
  const [isAdditionalInfoVisible, setIsAdditionalInfoVisible] = useState(false);

  // Этап распознавания: ожидание, открытие камеры, обработка фото.
  const [ocrStatus, setOcrStatus] = useState<
    'idle' | 'opening_camera' | 'recognizing'
  >('idle');

  // Сообщение о результате распознавания (успех или ошибка).
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);

  // Защита от повторного запуска до завершения текущей операции.
  const isBusyRef = useRef(false);

  const isOcrBusy = ocrStatus !== 'idle';

  // Источник измерения.
  const [measurementSource, setMeasurementSource] =
    useState<GlucoseMeasurementSource>('manual');

  const handleGlucoseChange = (text: string) => {
    setGlucoseValue(sanitizeGlucoseInput(text));

    // Если пользователь меняет значение вручную,
    // источником измерения становится ручной ввод.
    setMeasurementSource('manual');
    setOcrMessage(null);
  };

  const handleInsulinUnitsChange = (text: string) => {
    const sanitized = sanitizeNumericInput(text);
    setInsulinUnits(sanitized);

    if (!sanitized.trim()) {
      setInsulinType(null);
    }
  };

  /**
   * Получает фотографию через камеру или галерею,
   * открывает редактор обрезки, передаёт изображение в OCR
   * и заполняет поле глюкозы.
   *
   * Измерение не сохраняется автоматически.
   */
  const handleRecognizeWithCamera = async () => {
    if (isBusyRef.current) {
      return;
    }

    isBusyRef.current = true;
    setOcrMessage(null);
    setOcrStatus('opening_camera');

    try {
      // Перед открытием камеры проверяем разрешение Android.
      if (!USE_GALLERY_FOR_TESTING) {
        const hasCameraPermission = await requestCameraPermission();

        if (!hasCameraPermission) {
          setOcrMessage(
            'Нет доступа к камере. Разрешите его в настройках приложения или введите значение вручную.',
          );
          return;
        }
      }

      const pickerOptions = {
        mediaType: 'photo' as const,
        cropping: true,
        freeStyleCropEnabled: true,
        compressImageQuality: 0.9,
        cropperToolbarTitle: 'Выделите дисплей глюкометра',
        cropperChooseText: 'Использовать фото',
        cropperCancelText: 'Отмена',
      };

      // Получаем фотографию и открываем редактор обрезки.
      const image = USE_GALLERY_FOR_TESTING
        ? await ImagePicker.openPicker(pickerOptions)
        : await ImagePicker.openCamera(pickerOptions);

      if (!image.path) {
        setOcrMessage(
          'Не удалось получить фотографию. Введите значение вручную.',
        );
        return;
      }

      // Обрабатываем фотографию средствами Skia.
      setOcrStatus('recognizing');

      const processedImage = await processGlucoseImage(image.path);

      // Исследуем расположение сегментов на дисплее.
      diagnoseSevenSegmentImage(
        processedImage.grayscale,
        processedImage.width,
        processedImage.height,
      );

      // Пока сохраняем прежний OCR для сравнения результатов.
      const ocrResult = await recognizeGlucoseFromImage(image.path);
      const recognizedValue = ocrResult.value;

      // Проверяем, удалось ли извлечь значение
      // и соответствует ли оно допустимому диапазону.
      if (
        recognizedValue === null ||
        parseGlucoseValue(recognizedValue) === null
      ) {
        if (__DEV__) {
          console.log(
            'Распознанный текст глюкометра:',
            ocrResult.recognizedText,
          );
        }

        if (SHOW_OCR_DEBUG_TEXT) {
          Alert.alert(
            'Отладка OCR',
            `Распознанный текст:\n${ocrResult.recognizedText || '(пусто)'}`,
          );
        }

        setOcrMessage(
          'Не удалось уверенно распознать значение. Введите его вручную.',
        );
        return;
      }

      // Подставляем значение в существующее поле ввода.
      setGlucoseValue(sanitizeGlucoseInput(recognizedValue));
      setMeasurementSource('ocr');
      setOcrMessage(
        `Распознано: ${recognizedValue} ммоль/л. Сверьте с экраном глюкометра и при необходимости исправьте.`,
      );
    } catch (error) {
      // Закрытие камеры или редактора обрезки не является ошибкой.
      if (isPickerCancelled(error)) {
        return;
      }

      console.error('Ошибка распознавания глюкозы:', error);

      setOcrMessage(getPickerErrorMessage(error));
    } finally {
      isBusyRef.current = false;
      setOcrStatus('idle');
    }
  };

  const handleSave = async () => {
    const value = parseGlucoseValue(glucoseValue);

    if (value === null) {
      Alert.alert(
        'Некорректное значение',
        `Введите уровень глюкозы от ${MIN_GLUCOSE} до ${MAX_GLUCOSE} ммоль/л с точностью до одного знака после запятой.`,
      );
      return;
    }

    const parsedBreadUnits = parseOptionalNumber(breadUnits);
    const parsedInsulinUnits = parseOptionalNumber(insulinUnits);

    if (breadUnits.trim() && parsedBreadUnits === null) {
      Alert.alert('Некорректное значение', 'Проверьте количество ХЕ.');
      return;
    }

    if (insulinUnits.trim() && parsedInsulinUnits === null) {
      Alert.alert('Некорректное значение', 'Проверьте дозу инсулина.');
      return;
    }

    if (parsedInsulinUnits !== null && insulinType === null) {
      Alert.alert('Не выбран тип инсулина', 'Выберите тип инсулина.');
      return;
    }

    try {
      await saveGlucoseMeasurement(value, selectedTag, measurementSource, {
        breadUnits: parsedBreadUnits,
        insulinUnits: parsedInsulinUnits,
        insulinType,
      });

      // Возвращаемся на главный экран
      // и удаляем предыдущие экраны из стека.
      navigation.popToTop();
    } catch (error) {
      console.error('Ошибка сохранения измерения:', error);

      Alert.alert(
        'Ошибка',
        'Не удалось сохранить измерение. Попробуйте ещё раз.',
      );
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow p-6 pb-8"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Заголовок */}
          <View className="mb-6">
            <Text variant="heading">Новое измерение</Text>

            <Text variant="secondary" className="mt-2">
              Укажите уровень глюкозы. Дополнительную информацию можно добавить
              при необходимости.
            </Text>
          </View>

          {/* Распознавание значения камерой */}
          <Pressable
            onPress={handleRecognizeWithCamera}
            disabled={isOcrBusy}
            accessibilityRole="button"
            accessibilityState={{ disabled: isOcrBusy }}
            className={`mb-4 flex-row items-center justify-center rounded-xl border border-primary bg-surface px-4 py-4 ${
              isOcrBusy ? 'opacity-50' : ''
            }`}
          >
            {ocrStatus === 'recognizing' ? (
              <ActivityIndicator size="small" color="#64748B" />
            ) : (
              <Camera size={21} color="#64748B" />
            )}

            <RNText className="ml-3 font-semibold text-text">
              {ocrStatus === 'opening_camera'
                ? 'Открытие камеры...'
                : ocrStatus === 'recognizing'
                ? 'Распознавание...'
                : 'Распознать камерой'}
            </RNText>
          </Pressable>

          {/* Результат распознавания */}
          {ocrMessage !== null && (
            <Text variant="caption" className="-mt-2 mb-4">
              {ocrMessage}
            </Text>
          )}

          {/* Основное поле */}
          <Card className="mb-4">
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="font-semibold">
                Уровень глюкозы
              </Text>

              <Badge variant="outline">Обязательно</Badge>
            </View>

            <View className="mt-5 flex-row items-center">
              <Input
                className="flex-1 border-0 bg-transparent px-0 py-2 text-4xl font-bold"
                value={glucoseValue}
                onChangeText={handleGlucoseChange}
                placeholder="6,4"
                placeholderTextColor="#A3A3A3"
                keyboardType="decimal-pad"
                maxLength={5}
              />

              <Text variant="secondary" className="ml-3">
                ммоль/л
              </Text>
            </View>

            <View className="mt-2 border-t border-border pt-3">
              <Text variant="caption">
                Допустимый диапазон: от {MIN_GLUCOSE.toLocaleString('ru-RU')} до{' '}
                {MAX_GLUCOSE.toLocaleString('ru-RU')} ммоль/л.
              </Text>
            </View>
          </Card>

          {/* Переключатель дополнительных данных */}
          <Pressable
            onPress={() => setIsAdditionalInfoVisible(current => !current)}
            accessibilityRole="button"
            accessibilityState={{
              expanded: isAdditionalInfoVisible,
            }}
            className="mb-5 flex-row items-center justify-between rounded-xl border border-border bg-surface px-4 py-4"
          >
            <View className="flex-1 pr-3">
              <RNText className="font-semibold text-text">
                Дополнительная информация
              </RNText>

              <RNText className="mt-1 text-sm text-textSecondary">
                Контекст, питание и инсулин
              </RNText>
            </View>

            <View className="flex-row items-center">
              <Badge variant="secondary">Необязательно</Badge>

              <ChevronDown
                size={20}
                color="#64748B"
                style={{
                  marginLeft: 12,
                  transform: [
                    { rotate: isAdditionalInfoVisible ? '180deg' : '0deg' },
                  ],
                }}
              />
            </View>
          </Pressable>

          {/* Дополнительные поля */}
          {isAdditionalInfoVisible && (
            <>
              {/* Контекст измерения */}
              <Card className="mb-4">
                <Text variant="body" className="font-semibold">
                  Контекст измерения
                </Text>

                <Text variant="secondary" className="mt-2 mb-4">
                  Когда было выполнено измерение?
                </Text>

                <OptionSelector
                  options={TAG_OPTIONS}
                  selectedValue={selectedTag}
                  onSelect={setSelectedTag}
                  onDeselect={() => setSelectedTag(null)}
                />
              </Card>

              {/* Питание */}
              <Card className="mb-4">
                <Text variant="body" className="font-semibold">
                  Питание
                </Text>

                <Text variant="secondary" className="mt-2 mb-4">
                  Укажите количество съеденных хлебных единиц.
                </Text>

                <View className="flex-row items-center border-b border-border">
                  <Input
                    className="flex-1 border-0 bg-transparent px-0 py-3"
                    value={breadUnits}
                    onChangeText={text =>
                      setBreadUnits(sanitizeNumericInput(text))
                    }
                    placeholder="Например, 3,5"
                    placeholderTextColor="#A3A3A3"
                    keyboardType="decimal-pad"
                  />

                  <Text variant="secondary" className="ml-3">
                    ХЕ
                  </Text>
                </View>
              </Card>

              {/* Инсулин */}
              <Card className="mb-5">
                <Text variant="body" className="font-semibold">
                  Инсулин
                </Text>

                <Text variant="secondary" className="mt-2 mb-4">
                  Укажите введённую дозу инсулина.
                </Text>

                <View className="flex-row items-center border-b border-border">
                  <Input
                    className="flex-1 border-0 bg-transparent px-0 py-3"
                    value={insulinUnits}
                    onChangeText={handleInsulinUnitsChange}
                    placeholder="Например, 4"
                    placeholderTextColor="#A3A3A3"
                    keyboardType="decimal-pad"
                  />

                  <Text variant="secondary" className="ml-3">
                    ЕД
                  </Text>
                </View>

                {insulinUnits.trim().length > 0 && (
                  <View className="mt-5">
                    <Text variant="secondary" className="mb-3">
                      Тип инсулина
                    </Text>

                    <OptionSelector
                      options={INSULIN_OPTIONS}
                      selectedValue={insulinType}
                      onSelect={setInsulinType}
                    />
                  </View>
                )}
              </Card>
            </>
          )}

          {/* Кнопки действий */}
          <Button title="Сохранить измерение" onPress={handleSave} />

          <Button
            className="mt-2"
            variant="text"
            title="Отмена"
            onPress={() => navigation.goBack()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default AddGlucoseScreen;
