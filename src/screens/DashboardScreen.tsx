import { Alert, StatusBar, Text as RNText, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import {
  getLatestGlucoseMeasurement,
  type GlucoseMeasurementData,
} from '../services/glucoseService';

import { getGlucoseTagLabel } from '../utils/glucoseLabels';

import { Button, Card, Text } from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

function DashboardScreen({ navigation }: Props) {
  const [measurement, setMeasurement] = useState<GlucoseMeasurementData | null>(
    null,
  );

  // Загружаем последнее измерение при каждом открытии экрана
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      getLatestGlucoseMeasurement()
        .then(latestMeasurement => {
          if (isActive) {
            setMeasurement(latestMeasurement);
          }
        })
        .catch(error => {
          console.error('Ошибка загрузки измерения:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить данные измерений.');
          }
        });

      return () => {
        isActive = false;
      };
    }, []),
  );

  const formattedDate = measurement
    ? measurement.measuredAt.toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const formattedValue = measurement
    ? measurement.value.toLocaleString('ru-RU', {
        maximumFractionDigits: 2,
      })
    : null;

  return (
    <SafeAreaView className="screen">
      <StatusBar barStyle="dark-content" />
      <View className="flex-1 p-6">
        <RNText className="text-[26px] font-bold text-primary">
          DiabetesMonitor
        </RNText>

        <Text variant="secondary" className="mt-2 mb-8 text-base">
          Контроль уровня глюкозы
        </Text>

        <Card>
          <Text variant="body" className="font-semibold">
            Последнее измерение
          </Text>

          {measurement ? (
            <>
              <RNText className="mt-5 text-4xl font-bold text-text">
                {formattedValue}
                <RNText className="text-base font-normal text-textSecondary">
                  {' '}
                  ммоль/л
                </RNText>
              </RNText>

              <Text variant="secondary" className="mt-2">
                Контекст: {getGlucoseTagLabel(measurement.tag)}
              </Text>

              {/* Дополнительная информация */}
              {(measurement.breadUnits !== null ||
                measurement.insulinUnits !== null) && (
                <View className="mt-4 gap-2 rounded-xl bg-surface p-3">
                  {measurement.breadUnits !== null && (
                    <View className="flex-row items-center justify-between">
                      <RNText className="text-sm text-textSecondary">
                        Питание
                      </RNText>

                      <RNText className="font-semibold text-text">
                        {measurement.breadUnits.toLocaleString('ru-RU')} ХЕ
                      </RNText>
                    </View>
                  )}

                  {measurement.insulinUnits !== null && (
                    <View className="flex-row items-center justify-between">
                      <RNText className="text-sm text-textSecondary">
                        Инсулин
                      </RNText>

                      <RNText className="font-semibold text-text">
                        {measurement.insulinUnits.toLocaleString('ru-RU')} ЕД
                        {' · '}
                        {measurement.insulinType === 'short'
                          ? 'Короткий'
                          : 'Пролонгированный'}
                      </RNText>
                    </View>
                  )}
                </View>
              )}

              <Text variant="secondary" className="mt-2">
                {formattedDate}
              </Text>
            </>
          ) : (
            <>
              <RNText className="mt-5 text-4xl font-bold text-textMuted">
                — —
              </RNText>

              <Text variant="secondary" className="mt-2">
                Пока нет сохранённых измерений
              </Text>
            </>
          )}
        </Card>

        <Button
          className="mt-6"
          title="Добавить измерение"
          onPress={() => navigation.navigate('AddGlucose')}
        />
        <Button
          className="mt-3"
          title="История измерений"
          variant="secondary"
          onPress={() => navigation.navigate('History')}
        />
      </View>
    </SafeAreaView>
  );
}

export default DashboardScreen;
