import {
  Alert,
  StatusBar,
  Text as RNText,
  View,
  Pressable,
  ScrollView,
} from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import {
  getLatestGlucoseMeasurement,
  getTodayGlucoseStats,
  getGlucoseMeasurementsForPeriod,
  type GlucoseMeasurementData,
  type GlucoseChartPoint,
  type DailyGlucoseStats,
} from '../services/glucoseService';

import { getPatientTargetRange } from '../services/patientService';

import { getGlucoseTagLabel } from '../utils/glucoseLabels';

import { Badge, Button, Card, Text } from '../components/ui';
import GlucoseChart from '../components/GlucoseChart';

import { UserRound } from 'lucide-react-native';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

type TargetRange = {
  targetMin: number | null;
  targetMax: number | null;
};

type ChartPeriod = '7d' | '30d' | 'all';

const periodOptions: { value: ChartPeriod; label: string }[] = [
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: 'all', label: 'Всё время' },
];

function DashboardScreen({ navigation }: Props) {
  const [measurement, setMeasurement] = useState<GlucoseMeasurementData | null>(
    null,
  );

  const [targetRange, setTargetRange] = useState<TargetRange>({
    targetMin: null,
    targetMax: null,
  });

  const [dailyStats, setDailyStats] = useState<DailyGlucoseStats>({
    count: 0,
    average: null,
    min: null,
    max: null,
  });

  const [chartData, setChartData] = useState<GlucoseChartPoint[]>([]);
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>('7d');

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadDashboardData = async () => {
        try {
          const now = new Date();

          let startDate: Date;

          switch (chartPeriod) {
            case '7d':
              startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
              break;

            case '30d':
              startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
              break;

            case 'all':
              startDate = new Date(0);
              break;
          }

          const endDate = new Date(now.getTime() + 1);

          const [latestMeasurement, range, stats, measurementsForChart] =
            await Promise.all([
              getLatestGlucoseMeasurement(),
              getPatientTargetRange(),
              getTodayGlucoseStats(),
              getGlucoseMeasurementsForPeriod(startDate, endDate),
            ]);

          if (isActive) {
            setMeasurement(latestMeasurement);
            setTargetRange(range);
            setDailyStats(stats);
            setChartData(measurementsForChart);
          }
        } catch (error) {
          console.error('Ошибка загрузки данных Dashboard:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить данные.');
          }
        }
      };

      loadDashboardData();

      return () => {
        isActive = false;
      };
    }, [chartPeriod]),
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

  const formatGlucoseValue = (value: number) =>
    value.toLocaleString('ru-RU', {
      maximumFractionDigits: 2,
    });

  const formattedValue = measurement
    ? formatGlucoseValue(measurement.value)
    : null;

  const hasTargetRange =
    targetRange.targetMin !== null && targetRange.targetMax !== null;

  const isWithinTargetRange =
    measurement !== null &&
    hasTargetRange &&
    measurement.value >= targetRange.targetMin! &&
    measurement.value <= targetRange.targetMax!;

  const getTargetStatus = () => {
    if (!measurement) {
      return 'Нет данных для сравнения';
    }

    if (measurement.value < targetRange.targetMin!) {
      return 'Ниже заданного диапазона';
    }

    if (measurement.value > targetRange.targetMax!) {
      return 'Выше заданного диапазона';
    }

    return 'В пределах заданного диапазона';
  };

  const getTargetExplanation = () => {
    if (!measurement || !hasTargetRange) {
      return 'Добавьте измерение, чтобы сравнить его с целевым диапазоном.';
    }

    if (measurement.value < targetRange.targetMin!) {
      const difference = targetRange.targetMin! - measurement.value;

      return `Последнее значение ${formatGlucoseValue(
        measurement.value,
      )} ммоль/л на ${formatGlucoseValue(
        difference,
      )} ммоль/л ниже нижней границы (${formatGlucoseValue(
        targetRange.targetMin!,
      )} ммоль/л).`;
    }

    if (measurement.value > targetRange.targetMax!) {
      const difference = measurement.value - targetRange.targetMax!;

      return `Последнее значение ${formatGlucoseValue(
        measurement.value,
      )} ммоль/л на ${formatGlucoseValue(
        difference,
      )} ммоль/л выше верхней границы (${formatGlucoseValue(
        targetRange.targetMax!,
      )} ммоль/л).`;
    }

    return `Последнее значение ${formatGlucoseValue(
      measurement.value,
    )} ммоль/л находится в пределах заданного диапазона.`;
  };

  return (
    <SafeAreaView className="screen">
      <StatusBar barStyle="dark-content" />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          padding: 24,
          paddingBottom: 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Заголовок */}
        <View className="mb-8 flex-row items-start justify-between">
          <View className="flex-1">
            <RNText className="mt-2 text-3xl font-bold text-primary">
              DiabetesMonitor
            </RNText>

            <Text variant="secondary" className="mt-2">
              Контроль и история измерений глюкозы
            </Text>
          </View>

          <Pressable
            onPress={() => navigation.navigate('Profile')}
            accessibilityRole="button"
            accessibilityLabel="Открыть профиль"
            className="mt-2 h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
          >
            <UserRound size={22} color="#64748B" />
          </Pressable>
        </View>

        {/* Последнее измерение и целевой диапазон */}
        <Card className="mb-5">
          <View className="flex-row items-center justify-between">
            <Text variant="body" className="font-semibold">
              Последнее измерение
            </Text>

            {measurement && <Badge variant="outline">Сохранено</Badge>}
          </View>

          {measurement ? (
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
            <View className="items-center py-8">
              <RNText className="text-5xl font-bold text-textMuted">— —</RNText>

              <Text variant="secondary" className="mt-3 text-center">
                Пока нет сохранённых измерений
              </Text>

              <Text variant="caption" className="mt-1 text-center">
                Добавьте первое измерение, чтобы увидеть его здесь
              </Text>
            </View>
          )}

          <View className="mt-5 border-t border-border pt-5">
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="font-semibold">
                Целевой диапазон
              </Text>

              {hasTargetRange && measurement && (
                <Badge variant={isWithinTargetRange ? 'secondary' : 'outline'}>
                  {getTargetStatus()}
                </Badge>
              )}
            </View>

            {hasTargetRange ? (
              <>
                <View className="mt-4 flex-row items-center justify-between">
                  <View>
                    <Text variant="caption">Нижняя граница</Text>

                    <RNText className="mt-1 text-xl font-bold text-text">
                      {formatGlucoseValue(targetRange.targetMin!)}
                    </RNText>
                  </View>

                  <View className="items-end">
                    <Text variant="caption">Верхняя граница</Text>

                    <RNText className="mt-1 text-xl font-bold text-text">
                      {formatGlucoseValue(targetRange.targetMax!)}
                    </RNText>
                  </View>
                </View>

                <Text variant="caption" className="mt-1">
                  ммоль/л
                </Text>

                <View className="mt-4 rounded-lg bg-surface p-3">
                  <Text variant="secondary">{getTargetExplanation()}</Text>
                </View>
              </>
            ) : (
              <View className="mt-3">
                <Text variant="secondary">Целевой диапазон не настроен.</Text>

                <Button
                  title="Настроить диапазон"
                  variant="secondary"
                  className="mt-3"
                  onPress={() => navigation.navigate('Profile')}
                />
              </View>
            )}
          </View>
        </Card>

        {/* Статистика за сегодня */}
        <Card className="mb-5">
          <View className="flex-row items-center justify-between">
            <Text variant="body" className="font-semibold">
              Статистика за сегодня
            </Text>

            <Badge variant="outline">{dailyStats.count} измер.</Badge>
          </View>

          {dailyStats.count > 0 ? (
            <View className="mt-5 gap-5">
              <View>
                <Text variant="caption">Средняя глюкоза</Text>

                <View className="mt-1 flex-row items-baseline">
                  <RNText className="text-3xl font-bold text-text">
                    {formatGlucoseValue(dailyStats.average!)}
                  </RNText>

                  <Text variant="secondary" className="ml-2">
                    ммоль/л
                  </Text>
                </View>
              </View>

              <View className="flex-row justify-between border-t border-border pt-4">
                <View>
                  <Text variant="caption">Минимум</Text>

                  <RNText className="mt-1 text-xl font-bold text-text">
                    {formatGlucoseValue(dailyStats.min!)}
                  </RNText>
                </View>

                <View className="items-end">
                  <Text variant="caption">Максимум</Text>

                  <RNText className="mt-1 text-xl font-bold text-text">
                    {formatGlucoseValue(dailyStats.max!)}
                  </RNText>
                </View>
              </View>
            </View>
          ) : (
            <View className="py-5">
              <Text variant="secondary">Сегодня ещё нет измерений.</Text>

              <Text variant="caption" className="mt-1">
                Добавьте измерение, чтобы появилась дневная статистика.
              </Text>
            </View>
          )}
        </Card>

        {/* График динамики глюкозы */}
        <Card className="mb-5">
          <View className="mb-4">
            <Text variant="body" className="font-semibold">
              Динамика глюкозы
            </Text>

            <Text variant="caption" className="mt-1">
              Выберите период отображения измерений
            </Text>
          </View>

          <View className="mb-4 flex-row rounded-xl bg-surface p-1">
            {periodOptions.map(option => {
              const isSelected = chartPeriod === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => setChartPeriod(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  className={`flex-1 items-center rounded-lg px-2 py-2 ${
                    isSelected ? 'bg-white' : ''
                  }`}
                >
                  <RNText
                    className={`text-xs font-semibold ${
                      isSelected ? 'text-primary' : 'text-textMuted'
                    }`}
                  >
                    {option.label}
                  </RNText>
                </Pressable>
              );
            })}
          </View>

          <GlucoseChart data={chartData} />
        </Card>

        {/* Быстрые действия */}
        <View className="gap-3">
          <Button
            title="Добавить измерение"
            onPress={() => navigation.navigate('AddGlucose')}
          />

          <Button
            title="История измерений"
            variant="secondary"
            onPress={() => navigation.navigate('History')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default DashboardScreen;
