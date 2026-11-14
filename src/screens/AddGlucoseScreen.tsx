import {
  Alert,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { Button, Card, Input, Text } from '../components/ui';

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
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="p-4 pb-8"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text variant="secondary" className="mb-5">
            Введите показание уровня глюкозы и при необходимости дополнительную
            информацию.
          </Text>

          <Card>
            <Text variant="body" className="font-semibold">
              Уровень глюкозы
            </Text>

            <View className="mt-4 flex-row items-center border-b border-border">
              <Input
                className="flex-1 py-3 text-[32px] font-semibold"
                value={glucoseValue}
                onChangeText={handleGlucoseChange}
                placeholder="Например, 6,4"
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                maxLength={5}
              />

              <Text variant="secondary" className="ml-3">
                ммоль/л
              </Text>
            </View>

            <Text variant="caption" className="mt-3">
              Допустимый диапазон: от {MIN_GLUCOSE.toLocaleString('ru-RU')} до{' '}
              {MAX_GLUCOSE.toLocaleString('ru-RU')} ммоль/л.
            </Text>

            <View className="mt-6">
              <Text variant="body" className="font-semibold">
                Контекст измерения
              </Text>

              <Text variant="secondary" className="mt-1 mb-3">
                Выберите подходящий вариант (необязательно).
              </Text>

              <View className="flex-row flex-wrap gap-2">
                {TAG_OPTIONS.map(option => {
                  const isSelected = selectedTag === option.value;

                  return (
                    <Button
                      key={option.value}
                      title={option.label}
                      className="px-3"
                      variant={isSelected ? 'primary' : 'secondary'}
                      onPress={() =>
                        setSelectedTag(isSelected ? null : option.value)
                      }
                    />
                  );
                })}
              </View>
            </View>

            <View className="mt-6">
              <Text variant="body" className="font-semibold">
                Питание
              </Text>

              <Text variant="secondary" className="mt-1 mb-3">
                Укажите количество съеденных хлебных единиц (необязательно).
              </Text>

              <View className="flex-row items-center border-b border-border">
                <Input
                  className="flex-1 py-3"
                  value={breadUnits}
                  onChangeText={text =>
                    setBreadUnits(sanitizeNumericInput(text))
                  }
                  placeholder="Например, 3,5"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />

                <Text variant="secondary" className="ml-3">
                  ХЕ
                </Text>
              </View>
            </View>

            <View className="mt-6">
              <Text variant="body" className="font-semibold">
                Инсулин
              </Text>

              <Text variant="secondary" className="mt-1 mb-3">
                Укажите введённую дозу (необязательно).
              </Text>

              <View className="flex-row items-center border-b border-border">
                <Input
                  className="flex-1 py-3"
                  value={insulinUnits}
                  onChangeText={handleInsulinUnitsChange}
                  placeholder="Например, 4"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />

                <Text variant="secondary" className="ml-3">
                  ЕД
                </Text>
              </View>

              {insulinUnits.trim().length > 0 && (
                <View className="mt-4">
                  <Text variant="secondary" className="mb-3">
                    Тип инсулина
                  </Text>

                  <View className="flex-row flex-wrap gap-2">
                    {INSULIN_OPTIONS.map(option => {
                      const isSelected = insulinType === option.value;

                      return (
                        <Button
                          key={option.value}
                          title={option.label}
                          className="px-3"
                          variant={isSelected ? 'primary' : 'secondary'}
                          onPress={() => setInsulinType(option.value)}
                        />
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          </Card>

          <Button
            className="mt-5"
            title="Сохранить измерение"
            onPress={handleSave}
          />

          <Button
            className="mt-2"
            variant="text"
            title="Отмена"
            onPress={() => navigation.goBack()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default AddGlucoseScreen;
