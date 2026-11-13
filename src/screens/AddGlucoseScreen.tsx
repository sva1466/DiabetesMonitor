import { Alert, View } from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { Button, Card, Input, Text } from '../components/ui';

import { saveGlucoseMeasurement } from '../services/glucoseService';

import {
  MAX_GLUCOSE,
  MIN_GLUCOSE,
  parseGlucoseValue,
  sanitizeGlucoseInput,
} from '../utils/glucoseValidation';

type Props = NativeStackScreenProps<RootStackParamList, 'AddGlucose'>;

function AddGlucoseScreen({ navigation }: Props) {
  const [glucoseValue, setGlucoseValue] = useState('');

  // Фильтруем ввод с помощью общей функции
  const handleGlucoseChange = (text: string) => {
    setGlucoseValue(sanitizeGlucoseInput(text));
  };

  // Проверяем и сохраняем измерение
  const handleSave = async () => {
    const value = parseGlucoseValue(glucoseValue);

    if (value === null) {
      Alert.alert(
        'Некорректное значение',
        `Введите уровень глюкозы от ${MIN_GLUCOSE} до ${MAX_GLUCOSE} ммоль/л с точностью до одного знака после запятой.`,
      );
      return;
    }

    try {
      await saveGlucoseMeasurement(value);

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
    <SafeAreaView className="screen">
      <View className="flex-1 p-6">
        <Text variant="heading">Новое измерение</Text>

        <Text variant="secondary" className="mt-2 mb-8">
          Введите показание уровня глюкозы.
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
            {MAX_GLUCOSE.toLocaleString('ru-RU')},0 ммоль/л.
          </Text>
        </Card>

        <Button
          className="mt-6"
          title="Сохранить измерение"
          onPress={handleSave}
        />

        <Button
          className="mt-2"
          variant="text"
          title="Отмена"
          onPress={() => navigation.goBack()}
        />
      </View>
    </SafeAreaView>
  );
}

export default AddGlucoseScreen;
