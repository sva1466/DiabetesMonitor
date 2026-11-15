import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text as RNText,
  View,
} from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { database } from '../storage/database';
import Patient from '../storage/models/Patient';

import { Button, Card, Text } from '../components/ui';
import Input from '../components/ui/Input';

// Преобразование строки в число.
// Пустая строка означает, что настройка не задана.
function parseOptionalNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');

  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);

  return Number.isFinite(parsed) ? parsed : NaN;
}

function ProfileScreen() {
  const [targetMin, setTargetMin] = useState('');
  const [targetMax, setTargetMax] = useState('');
  const [alarmThreshold, setAlarmThreshold] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Загружаем настройки профиля при открытии экрана
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadProfile() {
        try {
          const patients = await database
            .get<Patient>('patients')
            .query()
            .fetch();

          const patient = patients[0];

          if (!patient) {
            throw new Error('Профиль пациента не найден.');
          }

          if (isActive) {
            setTargetMin(
              patient.targetMin !== null ? String(patient.targetMin) : '',
            );

            setTargetMax(
              patient.targetMax !== null ? String(patient.targetMax) : '',
            );

            setAlarmThreshold(
              patient.alarmThreshold !== null
                ? String(patient.alarmThreshold)
                : '',
            );
          }
        } catch (error) {
          console.error('Ошибка загрузки профиля:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить настройки профиля.');
          }
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      }

      loadProfile();

      return () => {
        isActive = false;
      };
    }, []),
  );

  // Сохранение настроек профиля
  const handleSave = async () => {
    const min = parseOptionalNumber(targetMin);
    const max = parseOptionalNumber(targetMax);
    const alarm = parseOptionalNumber(alarmThreshold);

    if (Number.isNaN(min) || Number.isNaN(max) || Number.isNaN(alarm)) {
      Alert.alert('Ошибка', 'Введите корректные числовые значения.');
      return;
    }

    if ((min === null) !== (max === null)) {
      Alert.alert(
        'Ошибка',
        'Укажите обе границы целевого диапазона или оставьте обе пустыми.',
      );
      return;
    }

    if (
      (min !== null && min <= 0) ||
      (max !== null && max <= 0) ||
      (alarm !== null && alarm <= 0)
    ) {
      Alert.alert('Ошибка', 'Все значения должны быть больше нуля.');
      return;
    }

    if (min !== null && max !== null && min >= max) {
      Alert.alert('Ошибка', 'Нижняя граница должна быть меньше верхней.');
      return;
    }

    setIsSaving(true);

    try {
      const patients = await database.get<Patient>('patients').query().fetch();

      const patient = patients[0];

      if (!patient) {
        throw new Error('Профиль пациента не найден.');
      }

      await database.write(async () => {
        await patient.update(record => {
          record.targetMin = min;
          record.targetMax = max;
          record.alarmThreshold = alarm;
        });
      });

      Alert.alert('Готово', 'Настройки профиля сохранены.');
    } catch (error) {
      console.error('Ошибка сохранения профиля:', error);

      Alert.alert('Ошибка', 'Не удалось сохранить настройки профиля.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView className="screen">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
          <Text variant="secondary" className="mt-4">
            Загрузка профиля...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="screen">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mb-6">
            <RNText className="text-2xl font-bold text-primary">
              Настройки профиля
            </RNText>

            <Text variant="secondary" className="mt-2">
              Персональные параметры контроля уровня глюкозы.
            </Text>
          </View>

          <Card className="mb-5">
            <View className="mb-5">
              <RNText className="text-lg font-semibold text-text">
                Целевой диапазон
              </RNText>

              <Text variant="secondary" className="mt-1">
                Нижняя и верхняя границы целевого уровня глюкозы.
              </Text>
            </View>

            <View className="gap-2">
              <RNText className="font-medium text-text">
                Нижняя граница (ммоль/л)
              </RNText>

              <Input
                value={targetMin}
                onChangeText={setTargetMin}
                placeholder="Например, 3,9"
                keyboardType="decimal-pad"
              />
            </View>

            <View className="mt-4 gap-2">
              <RNText className="font-medium text-text">
                Верхняя граница (ммоль/л)
              </RNText>

              <Input
                value={targetMax}
                onChangeText={setTargetMax}
                placeholder="Например, 10,0"
                keyboardType="decimal-pad"
              />
            </View>
          </Card>

          <Card className="mb-6">
            <View className="mb-4">
              <RNText className="text-lg font-semibold text-text">
                Порог тревоги
              </RNText>

              <Text variant="secondary" className="mt-1">
                Значение глюкозы, при достижении которого приложение сможет
                сигнализировать о потенциально опасном уровне.
              </Text>
            </View>

            <View className="gap-2">
              <RNText className="font-medium text-text">Порог (ммоль/л)</RNText>

              <Input
                value={alarmThreshold}
                onChangeText={setAlarmThreshold}
                placeholder="Например, 3,0"
                keyboardType="decimal-pad"
              />
            </View>
          </Card>

          <Button
            title={isSaving ? 'Сохранение...' : 'Сохранить настройки'}
            onPress={handleSave}
            disabled={isSaving}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default ProfileScreen;
