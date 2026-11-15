import {
  Alert,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text as RNText,
} from 'react-native';
import { useState } from 'react';
// import { SafeAreaView } from 'react-native-safe-area-context';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { Button, Card, Input, Text, Badge } from '../components/ui';

import {
  saveGlucoseMeasurement,
  type GlucoseMeasurementTag,
  type InsulinType,
} from '../services/glucoseService';

import {
  MAX_GLUCOSE,
  MIN_GLUCOSE,
  parseGlucoseValue,
  sanitizeGlucoseInput,
} from '../utils/glucoseValidation';

type Props = NativeStackScreenProps<RootStackParamList, 'AddGlucose'>;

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

// Разрешаем вводить положительные числа с точкой или запятой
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

// Универсальный переключатель для вариантов выбора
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

  const handleGlucoseChange = (text: string) => {
    setGlucoseValue(sanitizeGlucoseInput(text));
  };

  const handleInsulinUnitsChange = (text: string) => {
    const sanitized = sanitizeNumericInput(text);
    setInsulinUnits(sanitized);

    if (!sanitized.trim()) {
      setInsulinType(null);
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
      await saveGlucoseMeasurement(value, selectedTag, 'manual', {
        breadUnits: parsedBreadUnits,
        insulinUnits: parsedInsulinUnits,
        insulinType,
      });

      navigation.navigate('Dashboard');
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
              Заполните основные данные и при необходимости добавьте информацию
              о питании и инсулине.
            </Text>
          </View>

          {/* Уровень глюкозы */}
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

          {/* Контекст измерения */}
          <Card className="mb-4">
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="font-semibold">
                Контекст измерения
              </Text>

              <Badge variant="secondary">Необязательно</Badge>
            </View>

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
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="font-semibold">
                Питание
              </Text>

              <Badge variant="secondary">Необязательно</Badge>
            </View>

            <Text variant="secondary" className="mt-2 mb-4">
              Укажите количество съеденных хлебных единиц.
            </Text>

            <View className="flex-row items-center border-b border-border">
              <Input
                className="flex-1 border-0 bg-transparent px-0 py-3"
                value={breadUnits}
                onChangeText={text => setBreadUnits(sanitizeNumericInput(text))}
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
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="font-semibold">
                Инсулин
              </Text>

              <Badge variant="secondary">Необязательно</Badge>
            </View>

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
