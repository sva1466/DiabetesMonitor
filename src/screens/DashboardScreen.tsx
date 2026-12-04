import {
  Alert,
  StatusBar,
  Text as RNText,
  View,
  ScrollView,
} from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { DashboardScreenProps } from '../navigation/types';

import {
  getLatestGlucoseMeasurement,
  type GlucoseMeasurementData,
} from '../services/glucoseService';

import { getGlucoseTagLabel } from '../utils/glucoseLabels';

import { Badge, Button, Card, Text } from '../components/ui';

function DashboardScreen({ navigation }: DashboardScreenProps) {
  const [measurement, setMeasurement] = useState<GlucoseMeasurementData | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(true);

  // Загружаем последнее измерение при каждом открытии экрана
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadLatestMeasurement = async () => {
        try {
          const latestMeasurement = await getLatestGlucoseMeasurement();

          if (isActive) {
            setMeasurement(latestMeasurement);
          }
        } catch (error) {
          console.error('Ошибка загрузки последнего измерения:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить последнее измерение.');
          }
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      };

      loadLatestMeasurement();

      return () => {
        isActive = false;
      };
    }, []),
  );

  const formattedDate = measurement
    ? measurement.measuredAt.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const formattedTime = measurement
    ? measurement.measuredAt.toLocaleTimeString('ru-RU', {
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

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 24,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Заголовок */}
        <View className="mb-8 mt-2">
          <RNText className="text-3xl font-bold text-primary">
            DiabetesMonitor
          </RNText>

          <Text variant="secondary" className="mt-2">
            Контроль уровня глюкозы
          </Text>
        </View>

        {/* Последнее измерение */}
        <Card className="mb-6">
          <View className="flex-row items-center justify-between">
            <Text variant="body" className="font-semibold">
              Последнее измерение
            </Text>

            {measurement && <Badge variant="outline">Сохранено</Badge>}
          </View>

          {isLoading ? (
            <View className="items-center py-10">
              <Text variant="secondary">Загрузка измерения...</Text>
            </View>
          ) : measurement ? (
            <>
              <View className="mt-6">
                <RNText className="text-5xl font-bold text-text">
                  {formattedValue}
                </RNText>

                <Text variant="secondary" className="mt-1">
                  ммоль/л
                </Text>
              </View>

              <View className="mt-5">
                <Text variant="secondary">
                  {formattedDate} · {formattedTime}
                </Text>
              </View>

              <View className="mt-4 flex-row flex-wrap gap-2">
                <Badge variant="outline">
                  {getGlucoseTagLabel(measurement.tag)}
                </Badge>
              </View>

              {(measurement.breadUnits !== null ||
                measurement.insulinUnits !== null) && (
                <View className="mt-5 gap-3 border-t border-border pt-4">
                  {measurement.breadUnits !== null && (
                    <View className="flex-row items-center justify-between">
                      <Text variant="secondary">Питание</Text>

                      <Badge variant="secondary">
                        {measurement.breadUnits.toLocaleString('ru-RU')} ХЕ
                      </Badge>
                    </View>
                  )}

                  {measurement.insulinUnits !== null && (
                    <View className="flex-row items-center justify-between">
                      <Text variant="secondary">Инсулин</Text>

                      <Badge variant="secondary">
                        {measurement.insulinUnits.toLocaleString('ru-RU')} ЕД
                        {' · '}
                        {measurement.insulinType === 'short'
                          ? 'Короткий'
                          : 'Пролонгированный'}
                      </Badge>
                    </View>
                  )}
                </View>
              )}
            </>
          ) : (
            <View className="items-center py-10">
              <RNText className="text-5xl font-bold text-textMuted">— —</RNText>

              <Text variant="secondary" className="mt-3 text-center">
                Пока нет сохранённых измерений
              </Text>

              <Text variant="caption" className="mt-1 text-center">
                Добавьте первое измерение, чтобы начать вести историю.
              </Text>
            </View>
          )}
        </Card>

        {/* Основное действие */}
        <Button
          title="Добавить измерение"
          onPress={() => navigation.navigate('AddGlucose')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

export default DashboardScreen;
