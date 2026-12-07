import { useCallback, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Card, Button, Text } from './ui';

import { predictHypoglycemiaRisk } from '../services/glucosePredictionService';

import {
  getLatestGlucosePrediction,
  isGlucosePredictionStale,
  saveGlucosePrediction,
} from '../services/glucosePredictionStorageService';

// Данные для отображения результата
type PredictionDisplayData = {
  probability30_60: number;
  probability60_120: number;
  probability120_240: number;
  calculatedAt: Date;
};

function GlucosePredictionCard() {
  const [prediction, setPrediction] = useState<PredictionDisplayData | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(false);

  const [message, setMessage] = useState('Прогноз ещё не рассчитан.');

  // Загружаем последний сохранённый прогноз
  // при открытии экрана истории
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadPrediction = async () => {
        try {
          const latest = await getLatestGlucosePrediction(false);

          if (!isActive) {
            return;
          }

          if (!latest) {
            setPrediction(null);
            setMessage('Прогноз ещё не рассчитан.');
            return;
          }

          // Проверяем, не изменились ли исходные измерения
          const isStale = await isGlucosePredictionStale(latest);

          if (!isActive) {
            return;
          }

          if (isStale) {
            setPrediction(null);
            setMessage(
              'Исходные измерения изменились. Рассчитайте прогноз заново.',
            );
            return;
          }

          setPrediction({
            probability30_60: latest.probability30_60,
            probability60_120: latest.probability60_120,
            probability120_240: latest.probability120_240,
            calculatedAt: latest.calculatedAt,
          });

          setMessage('');
        } catch (error) {
          console.error('[ML] Ошибка загрузки прогноза:', error);

          if (isActive) {
            setMessage('Не удалось загрузить сохранённый прогноз.');
          }
        }
      };

      void loadPrediction();

      return () => {
        isActive = false;
      };
    }, []),
  );

  // Запускаем расчёт по реальным измерениям
  const handleCalculate = async () => {
    try {
      setIsLoading(true);
      setMessage('');

      const result = await predictHypoglycemiaRisk();

      if (result.status === 'insufficient_history') {
        setPrediction(null);
        setMessage(
          'Недостаточно измерений. Для расчёта необходимы четыре подходящие записи.',
        );
        return;
      }

      if (result.status === 'invalid_history') {
        setPrediction(null);
        setMessage(result.message);
        return;
      }

      // Сохраняем результат в базу данных
      await saveGlucosePrediction(result, false);

      setPrediction({
        probability30_60: result.probabilities.A_30_60,
        probability60_120: result.probabilities.B_60_120,
        probability120_240: result.probabilities.C_120_240,
        calculatedAt: new Date(),
      });

      setMessage('');

      console.log('[ML] Прогноз успешно рассчитан:', result.probabilities);
    } catch (error) {
      console.error('[ML] Ошибка расчёта прогноза:', error);

      setPrediction(null);
      setMessage('Не удалось рассчитать прогноз. Попробуйте ещё раз.');
    } finally {
      setIsLoading(false);
    }
  };

  // Форматируем вероятность в процентах
  const formatProbability = (value: number) => {
    return `${(value * 100).toLocaleString('ru-RU', {
      maximumFractionDigits: 1,
    })}%`;
  };

  return (
    <Card className="mb-6">
      <View className="gap-3">
        <Text variant="body" className="font-semibold">
          Оценка риска гипогликемии
        </Text>

        <Text variant="secondary">
          Экспериментальный прогноз на основе последних измерений глюкозы.
        </Text>

        {isLoading ? (
          <View className="items-center gap-2 py-4">
            <ActivityIndicator size="large" color="#2563EB" />
            <Text variant="secondary">Выполняется расчёт...</Text>
          </View>
        ) : prediction ? (
          <View className="gap-3 rounded-xl bg-surface p-4">
            <Text variant="caption">
              Расчёт выполнен по измерениям пациента.
            </Text>

            <Text variant="secondary">
              Модель оценивает вероятность того, что в соответствующем временном
              интервале будет зарегистрировано хотя бы одно значение глюкозы
              ниже 3,9 ммоль/л (70 мг/дл).
            </Text>

            <View className="flex-row justify-between">
              <Text>30–60 минут</Text>
              <Text className="font-semibold">
                {formatProbability(prediction.probability30_60)}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <Text>60–120 минут</Text>
              <Text className="font-semibold">
                {formatProbability(prediction.probability60_120)}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <Text>120–240 минут</Text>
              <Text className="font-semibold">
                {formatProbability(prediction.probability120_240)}
              </Text>
            </View>

            <Text variant="caption">
              Рассчитано: {prediction.calculatedAt.toLocaleString('ru-RU')}
            </Text>
          </View>
        ) : (
          <View className="rounded-xl bg-surface p-4">
            <Text variant="secondary">{message}</Text>
          </View>
        )}

        <Button
          title={isLoading ? 'Расчёт...' : 'Получить оценку риска'}
          onPress={handleCalculate}
          disabled={isLoading}
        />

        <Text variant="caption">
          Результаты являются экспериментальной оценкой модели и не заменяют
          медицинскую диагностику.
        </Text>
      </View>
    </Card>
  );
}

export default GlucosePredictionCard;
