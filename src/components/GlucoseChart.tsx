import React from 'react';
import { View, Text } from 'react-native';
import { CartesianChart, Line as ChartLine } from 'victory-native';
import { Line as SkiaLine, Rect, Circle, matchFont } from 'react-native-skia';

import type { GlucoseChartPoint } from '../services/glucoseService';

type GlucoseChartProps = {
  data: GlucoseChartPoint[];
  targetMin: number | null;
  targetMax: number | null;
  isToday: boolean;
};

// Акцентный цвет линии и точек.
const chartColor = '#000000';

const axisFont = matchFont({
  fontFamily: 'sans-serif',
  fontSize: 10,
});

export default function GlucoseChart({
  data,
  targetMin,
  targetMax,
  isToday,
}: GlucoseChartProps) {
  const hasTargetRange =
    targetMin !== null && targetMax !== null && targetMin < targetMax;

  // Для построения линии необходимо минимум две точки.
  if (data.length < 2) {
    return (
      <View className="mt-2">
        <Text className="py-6 text-center text-sm text-gray-500">
          Недостаточно измерений для построения графика. Добавьте ещё измерения,
          чтобы увидеть динамику.
        </Text>
      </View>
    );
  }

  // Преобразуем даты в числовые значения для оси X.
  const chartData = data.map(point => ({
    timestamp: point.measuredAt.getTime(),
    value: point.value,
  }));

  // Определяем границы вертикальной шкалы.
  // Учитываем как измерения, так и целевой диапазон.
  const dataMin = chartData.reduce(
    (min, point) => Math.min(min, point.value),
    Infinity,
  );

  const dataMax = chartData.reduce(
    (max, point) => Math.max(max, point.value),
    -Infinity,
  );

  const referenceMin = hasTargetRange ? Math.min(dataMin, targetMin!) : dataMin;

  const referenceMax = hasTargetRange ? Math.max(dataMax, targetMax!) : dataMax;

  const verticalPadding = Math.max((referenceMax - referenceMin) * 0.12, 0.5);

  const domainMin = Math.max(0, Math.floor(referenceMin - verticalPadding));

  const domainMax = Math.ceil(referenceMax + verticalPadding);

  // Для периода «Сегодня» показываем время,
  // для остальных периодов — дату.
  const formatXAxisLabel = (value: number) => {
    const date = new Date(value);

    if (isToday) {
      return date.toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
      });
    }

    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
    });
  };

  return (
    <View className="mt-2">
      <Text className="mb-2 text-xs text-gray-500">Глюкоза, ммоль/л</Text>

      <View className="h-[250px] w-full">
        <CartesianChart
          data={chartData}
          xKey="timestamp"
          yKeys={['value']}
          domain={{
            y: [domainMin, domainMax],
          }}
          domainPadding={{
            left: 8,
            right: 8,
            top: 12,
            bottom: 8,
          }}
          xAxis={{
            font: axisFont,
            tickCount: 5,
            labelColor: '#64748B',
            lineColor: '#94A3B8',
            labelOffset: 8,
            formatXLabel: formatXAxisLabel,
          }}
          yAxis={[
            {
              yKeys: ['value'],
              font: axisFont,
              tickCount: 5,
              labelColor: '#64748B',
              lineColor: '#94A3B8',
              labelOffset: 8,
              formatYLabel: value =>
                Number(value).toLocaleString('ru-RU', {
                  maximumFractionDigits: 1,
                }),
            },
          ]}
          frame={{
            lineColor: '#CBD5E1',
            lineWidth: 0.8,
          }}
        >
          {({ points, chartBounds, xTicks, yTicks, xScale, yScale }) => (
            <>
              {/* Зона низких значений */}
              {hasTargetRange && (
                <Rect
                  x={chartBounds.left}
                  y={yScale(targetMin!)}
                  width={chartBounds.right - chartBounds.left}
                  height={Math.max(0, chartBounds.bottom - yScale(targetMin!))}
                  color="#FEE2E2"
                />
              )}

              {/* Зона повышенных значений */}
              {hasTargetRange && (
                <Rect
                  x={chartBounds.left}
                  y={chartBounds.top}
                  width={chartBounds.right - chartBounds.left}
                  height={Math.max(0, yScale(targetMax!) - chartBounds.top)}
                  color="#FEF3C7"
                />
              )}

              {/* Целевой диапазон */}
              {hasTargetRange && (
                <Rect
                  x={chartBounds.left}
                  y={yScale(targetMax!)}
                  width={chartBounds.right - chartBounds.left}
                  height={Math.max(0, yScale(targetMin!) - yScale(targetMax!))}
                  color="#DCFCE7"
                />
              )}

              {/* Горизонтальная сетка */}
              {yTicks.map((tick, index) => {
                const y = yScale(tick);

                return (
                  <SkiaLine
                    key={`horizontal-${index}`}
                    p1={{ x: chartBounds.left, y }}
                    p2={{ x: chartBounds.right, y }}
                    color="#CBD5E1"
                    strokeWidth={0.7}
                  />
                );
              })}

              {/* Вертикальная сетка */}
              {xTicks.map((tick, index) => {
                const x = xScale(tick);

                return (
                  <SkiaLine
                    key={`vertical-${index}`}
                    p1={{ x, y: chartBounds.top }}
                    p2={{ x, y: chartBounds.bottom }}
                    color="#E2E8F0"
                    strokeWidth={0.7}
                  />
                );
              })}

              {/* Линия измерений */}
              <ChartLine
                points={points.value}
                color={chartColor}
                strokeWidth={2.5}
                curveType="linear"
              />

              {/* Точки отдельных измерений */}
              {points.value.map((point, index) => {
                // Skia Circle принимает только числовые координаты.
                // Пропускаем точки, координаты которых равны null или undefined.
                if (
                  typeof point.x !== 'number' ||
                  typeof point.y !== 'number'
                ) {
                  return null;
                }

                const x = point.x;
                const y = point.y;

                return (
                  <React.Fragment key={`measurement-${index}`}>
                    {/* Белая обводка точки */}
                    <Circle cx={x} cy={y} r={5} color="#000000" />

                    {/* Основная точка */}
                    <Circle cx={x} cy={y} r={4} color={chartColor} />
                  </React.Fragment>
                );
              })}
            </>
          )}
        </CartesianChart>
      </View>

      {/* Легенда цветовых зон */}
      {hasTargetRange && (
        <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-2">
          <View className="flex-row items-center gap-2">
            <View
              className="h-3 w-3 rounded-sm"
              style={{ backgroundColor: '#FCA5A5' }}
            />
            <Text className="text-xs text-gray-600">Ниже цели</Text>
          </View>

          <View className="flex-row items-center gap-2">
            <View
              className="h-3 w-3 rounded-sm"
              style={{ backgroundColor: '#86EFAC' }}
            />
            <Text className="text-xs text-gray-600">Целевой диапазон</Text>
          </View>

          <View className="flex-row items-center gap-2">
            <View
              className="h-3 w-3 rounded-sm"
              style={{ backgroundColor: '#FCD34D' }}
            />
            <Text className="text-xs text-gray-600">Выше цели</Text>
          </View>
        </View>
      )}

      {!hasTargetRange && (
        <Text className="mt-2 text-xs text-gray-500">
          Настройте целевой диапазон в профиле, чтобы увидеть цветовые зоны.
        </Text>
      )}
    </View>
  );
}
