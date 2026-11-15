import React from 'react';
import { View, Text } from 'react-native';
import { CartesianChart, Line } from 'victory-native';

import { GlucoseChartPoint } from '../services/glucoseService';

type GlucoseChartProps = {
  data: GlucoseChartPoint[];
};

export default function GlucoseChart({ data }: GlucoseChartProps) {
  // Для построения графика необходимо минимум две точки.
  if (data.length < 2) {
    return (
      <View className="mb-4 rounded-2xl bg-white p-4">
        <Text className="mb-4 text-lg font-semibold text-gray-900">
          Динамика глюкозы
        </Text>

        <Text className="py-6 text-center text-sm text-gray-500">
          Недостаточно измерений для построения графика.
        </Text>
      </View>
    );
  }

  // Преобразуем даты в числовые значения для оси X.
  const chartData = data.map(point => ({
    timestamp: point.measuredAt.getTime(),
    value: point.value,
  }));

  return (
    <View className="mb-4 rounded-2xl bg-white p-4">
      <Text className="mb-4 text-lg font-semibold text-gray-900">
        Динамика глюкозы
      </Text>

      <View className="h-[220px]">
        <CartesianChart
          data={chartData}
          xKey="timestamp"
          yKeys={['value']}
          domainPadding={{
            left: 16,
            right: 16,
            top: 20,
            bottom: 10,
          }}
        >
          {({ points }) => (
            <Line
              points={points.value}
              color="#3B82F6"
              strokeWidth={3}
              curveType="linear"
            />
          )}
        </CartesianChart>
      </View>

      <Text className="mt-2 text-xs text-gray-500">
        Значения глюкозы, ммоль/л
      </Text>
    </View>
  );
}
