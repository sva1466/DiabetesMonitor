import { useCallback, useState } from 'react';
import RNFS from 'react-native-fs';
import { generatePDF } from 'react-native-html-to-pdf';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  Text as RNText,
  TextInput,
  View,
  NativeModules,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown } from 'lucide-react-native';

import {
  deleteGlucoseMeasurement,
  getGlucoseMeasurements,
  updateGlucoseMeasurement,
  type GlucoseMeasurementData,
  type GlucoseMeasurementTag,
  type GlucoseMeasurementContext,
  type InsulinType,
  type GlucoseChartPoint,
} from '../services/glucoseService';

import { getPatientTargetRange } from '../services/patientService';

import {
  MAX_GLUCOSE,
  MIN_GLUCOSE,
  parseGlucoseValue,
  sanitizeGlucoseInput,
} from '../utils/glucoseValidation';

import { getGlucoseTagLabel } from '../utils/glucoseLabels';

import { Button, Badge, Card, Text } from '../components/ui';

import GlucoseChart from '../components/GlucoseChart';
import GlucosePredictionCard from '../components/GlucosePredictionCard';

interface FileSaverNativeModule {
  saveFile(
    sourcePath: string,
    fileName: string,
    mimeType: string,
  ): Promise<boolean>;
}

const FileSaver = NativeModules.FileSaver as FileSaverNativeModule;

// Доступные периоды фильтрации
type HistoryFilter = 'all' | 'today' | '7days' | '30days';

// Варианты фильтрации
const filterOptions: { label: string; value: HistoryFilter }[] = [
  { label: 'Все', value: 'all' },
  { label: 'Сегодня', value: 'today' },
  { label: '7 дней', value: '7days' },
  { label: '30 дней', value: '30days' },
];

function HistoryScreen() {
  const [measurements, setMeasurements] = useState<GlucoseMeasurementData[]>(
    [],
  );

  const [isLoading, setIsLoading] = useState(true);

  // Целевой диапазон глюкозы из настроек профиля
  const [targetRange, setTargetRange] = useState<{
    targetMin: number | null;
    targetMax: number | null;
  }>({
    targetMin: null,
    targetMax: null,
  });

  // Данные редактируемого измерения
  const [editingMeasurement, setEditingMeasurement] =
    useState<GlucoseMeasurementData | null>(null);

  const [editedValue, setEditedValue] = useState('');

  const [selectedTag, setSelectedTag] = useState<GlucoseMeasurementTag | null>(
    null,
  );

  // Дополнительный контекст
  const [editedBreadUnits, setEditedBreadUnits] = useState('');
  const [editedInsulinUnits, setEditedInsulinUnits] = useState('');

  const [selectedInsulinType, setSelectedInsulinType] =
    useState<InsulinType | null>(null);

  // Состояние раскрытия дополнительной информации
  const [isAdditionalInfoVisible, setIsAdditionalInfoVisible] = useState(false);

  const [isSaving, setIsSaving] = useState(false);

  const [isExporting, setIsExporting] = useState(false);

  const [selectedFilter, setSelectedFilter] = useState<HistoryFilter>('all');

  // Загружаем историю и целевой диапазон при каждом открытии экрана
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      setIsLoading(true);

      const loadHistory = async () => {
        try {
          const [history, target] = await Promise.all([
            getGlucoseMeasurements(),
            getPatientTargetRange(),
          ]);

          if (isActive) {
            setMeasurements(history);
            setTargetRange(target);
          }
        } catch (error) {
          console.error('Ошибка загрузки истории:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить историю измерений.');
          }
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      };

      void loadHistory();

      return () => {
        isActive = false;
      };
    }, []),
  );

  // Фильтруем измерения по выбранному периоду
  const filteredMeasurements = measurements.filter(measurement => {
    const measurementDate = measurement.measuredAt;
    const now = new Date();

    if (selectedFilter === 'all') {
      return true;
    }

    if (selectedFilter === 'today') {
      return measurementDate.toDateString() === now.toDateString();
    }

    const days = selectedFilter === '7days' ? 7 : 30;

    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);

    return measurementDate >= startDate && measurementDate <= now;
  });

  // Рассчитываем статистику по выбранному периоду
  const measurementValues = filteredMeasurements.map(
    measurement => measurement.value,
  );

  const averageGlucose =
    measurementValues.length > 0
      ? measurementValues.reduce((sum, value) => sum + value, 0) /
        measurementValues.length
      : null;

  const minGlucose =
    measurementValues.length > 0 ? Math.min(...measurementValues) : null;

  const maxGlucose =
    measurementValues.length > 0 ? Math.max(...measurementValues) : null;

  // Подготавливаем данные для графика в хронологическом порядке
  const chartData: GlucoseChartPoint[] = [...filteredMeasurements]
    .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime())
    .map(measurement => ({
      id: measurement.id,
      value: measurement.value,
      measuredAt: measurement.measuredAt,
    }));

  // Форматирование статистических значений
  const formatStatValue = (value: number | null) => {
    if (value === null) {
      return '—';
    }

    return value.toLocaleString('ru-RU', {
      maximumFractionDigits: 1,
    });
  };

  // Форматируем дату и время для отчёта
  const formatMeasurementDate = (date: Date) =>
    date.toLocaleDateString('ru-RU');

  const formatMeasurementTime = (date: Date) =>
    date.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });

  // Экранируем специальные символы для HTML
  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');

  // Формируем SVG-график динамики глюкозы для PDF
  const generateGlucoseChartSvg = (
    data: GlucoseChartPoint[],
    targetMin: number | null,
    targetMax: number | null,
    isToday: boolean,
  ): string => {
    if (data.length < 2) {
      return `
        <p class="chart-empty">
          Недостаточно измерений для построения графика.
        </p>
      `;
    }

    const width = 720;
    const height = 300;
    const left = 65;
    const right = 20;
    const top = 25;
    const bottom = 55;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;

    const sortedData = [...data].sort(
      (a, b) => a.measuredAt.getTime() - b.measuredAt.getTime(),
    );

    const hasTargetRange =
      targetMin !== null && targetMax !== null && targetMin < targetMax;

    const values = sortedData.map(point => point.value);
    const dataMin = Math.min(...values);
    const dataMax = Math.max(...values);

    const referenceMin = hasTargetRange
      ? Math.min(dataMin, targetMin!)
      : dataMin;
    const referenceMax = hasTargetRange
      ? Math.max(dataMax, targetMax!)
      : dataMax;

    const padding = Math.max((referenceMax - referenceMin) * 0.12, 0.5);
    const domainMin = Math.max(0, Math.floor(referenceMin - padding));
    const domainMax = Math.ceil(referenceMax + padding);
    const valueRange = Math.max(domainMax - domainMin, 1);

    const xMin = sortedData[0].measuredAt.getTime();
    const xMax = sortedData[sortedData.length - 1].measuredAt.getTime();
    const timeRange = Math.max(xMax - xMin, 1);

    const getX = (date: Date) =>
      left + ((date.getTime() - xMin) / timeRange) * plotWidth;
    const getY = (value: number) =>
      top + ((domainMax - value) / valueRange) * plotHeight;

    const formatValue = (value: number) =>
      value.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

    const formatDate = (date: Date) =>
      isToday
        ? date.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : date.toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
          });

    const gridLines = Array.from({ length: 5 }, (_, index) => {
      const value = domainMin + (valueRange * index) / 4;
      const position = getY(value);
      return `
        <line x1="${left}" y1="${position}" x2="${
        width - right
      }" y2="${position}"
          stroke="#D5D9DC" stroke-width="1" />
        <text x="${left - 10}" y="${position + 4}" text-anchor="end"
          font-size="12" fill="#59636B">${formatValue(value)}</text>
      `;
    }).join('');

    const targetZones = hasTargetRange
      ? `
        <rect x="${left}" y="${top}" width="${plotWidth}"
          height="${Math.max(0, getY(targetMax!) - top)}" fill="#F8E8E4" />
        <rect x="${left}" y="${getY(targetMax!)}" width="${plotWidth}"
          height="${Math.max(
            0,
            getY(targetMin!) - getY(targetMax!),
          )}" fill="#E8F0E8" />
        <rect x="${left}" y="${getY(targetMin!)}" width="${plotWidth}"
          height="${Math.max(
            0,
            top + plotHeight - getY(targetMin!),
          )}" fill="#F8E8E4" />
      `
      : '';

    const linePoints = sortedData
      .map(point => `${getX(point.measuredAt)},${getY(point.value)}`)
      .join(' ');

    const circles = sortedData
      .map(
        point => `
          <circle cx="${getX(point.measuredAt)}" cy="${getY(point.value)}"
            r="5" fill="#263238" stroke="#FFFFFF" stroke-width="1.5" />
        `,
      )
      .join('');

    const xLabels = Array.from({ length: 5 }, (_, index) => {
      const date = new Date(xMin + (timeRange * index) / 4);
      const position = left + (plotWidth * index) / 4;
      return `
        <text x="${position}" y="${height - 20}" text-anchor="middle"
          font-size="11" fill="#59636B">${formatDate(date)}</text>
      `;
    }).join('');

    return `
      <div class="chart-container">
        <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${width} ${height}">
          ${targetZones}
          ${gridLines}
          <polyline points="${linePoints}" fill="none" stroke="#263238"
            stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
          ${circles}
          ${xLabels}
          <text x="${left}" y="14" font-size="12" fill="#59636B">Глюкоза, ммоль/л</text>
        </svg>
      </div>
    `;
  };

  // Подготавливаем дополнительную информацию измерения
  const getMeasurementContext = (measurement: GlucoseMeasurementData) => {
    const parts: string[] = [];

    if (measurement.tag) {
      parts.push(getGlucoseTagLabel(measurement.tag));
    }

    if (measurement.breadUnits !== null) {
      parts.push(`${measurement.breadUnits} ХЕ`);
    }

    if (measurement.insulinUnits !== null) {
      const insulinType =
        measurement.insulinType === 'short' ? 'короткий' : 'пролонгированный';

      parts.push(`${measurement.insulinUnits} ЕД (${insulinType})`);
    }

    return parts.length > 0 ? parts.join(', ') : '—';
  };

  // Экспортируем историю в CSV
  const handleExportCSV = async () => {
    if (filteredMeasurements.length === 0) {
      Alert.alert('Нет данных', 'Нет измерений для экспорта.');
      return;
    }

    try {
      setIsExporting(true);

      const headers = [
        'Дата',
        'Время',
        'Глюкоза (ммоль/л)',
        'Контекст',
        'ХЕ',
        'Инсулин (ЕД)',
        'Тип инсулина',
      ];

      const rows = [...filteredMeasurements]
        .sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime())
        .map(measurement => [
          formatMeasurementDate(measurement.measuredAt),
          formatMeasurementTime(measurement.measuredAt),
          measurement.value.toString().replace('.', ','),
          getGlucoseTagLabel(measurement.tag),
          measurement.breadUnits?.toString().replace('.', ',') ?? '',
          measurement.insulinUnits?.toString().replace('.', ',') ?? '',
          measurement.insulinType === 'short'
            ? 'Короткий'
            : measurement.insulinType === 'prolonged'
            ? 'Пролонгированный'
            : '',
        ]);

      const csvEscape = (value: string) => `"${value.replace(/"/g, '""')}"`;

      const csvContent = [headers, ...rows]
        .map(row => row.map(csvEscape).join(';'))
        .join('\r\n');

      const fileName = `glucose_history_${Date.now()}.csv`;
      const filePath = `${RNFS.CachesDirectoryPath}/${fileName}`;

      // BOM помогает Excel корректно распознавать UTF-8
      await RNFS.writeFile(filePath, `\uFEFF${csvContent}`, 'utf8');

      const saved = await FileSaver.saveFile(filePath, fileName, 'text/csv');

      if (saved) {
        Alert.alert(
          'Экспорт завершён',
          `Файл ${fileName} сохранён на устройстве.`,
        );
      }
    } catch (error) {
      console.error('Ошибка экспорта CSV:', error);
      Alert.alert('Ошибка', 'Не удалось экспортировать историю в CSV.');
    } finally {
      setIsExporting(false);
    }
  };

  // Экспортируем историю в PDF
  const handleExportPDF = async () => {
    if (filteredMeasurements.length === 0) {
      Alert.alert('Нет данных', 'Нет измерений для экспорта.');
      return;
    }

    try {
      setIsExporting(true);

      const sortedMeasurements = [...filteredMeasurements].sort(
        (a, b) => a.measuredAt.getTime() - b.measuredAt.getTime(),
      );

      const periodLabel =
        filterOptions.find(option => option.value === selectedFilter)?.label ??
        'Все измерения';

      const tableRows = sortedMeasurements
        .map(
          measurement => `
            <tr>
              <td>${escapeHtml(
                formatMeasurementDate(measurement.measuredAt),
              )}</td>
              <td>${escapeHtml(
                formatMeasurementTime(measurement.measuredAt),
              )}</td>
              <td>${escapeHtml(measurement.value.toLocaleString('ru-RU'))}</td>
              <td>${escapeHtml(getMeasurementContext(measurement))}</td>
            </tr>
          `,
        )
        .join('');

      const chartSvg = generateGlucoseChartSvg(
        chartData,
        targetRange.targetMin,
        targetRange.targetMax,
        selectedFilter === 'today',
      );

      const hasTargetRange =
        targetRange.targetMin !== null &&
        targetRange.targetMax !== null &&
        targetRange.targetMin < targetRange.targetMax;

      const targetDescription = hasTargetRange
        ? `
            <div class="legend">
              <span class="legend-item">
                <span class="legend-color below"></span>
                Вне целевого диапазона
              </span>
              <span class="legend-item">
                <span class="legend-color target"></span>
                Целевой диапазон
              </span>
            </div>
            <p class="info">
              Целевой диапазон: ${formatStatValue(targetRange.targetMin)} –
              ${formatStatValue(targetRange.targetMax)} ммоль/л
            </p>
          `
        : `
            <p class="info">Целевой диапазон не настроен в профиле.</p>
          `;

      const html = `
        <!DOCTYPE html>
        <html lang="ru">
          <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <style>
              body {
                font-family: Arial, sans-serif;
                padding: 24px;
                color: #263238;
                background: #FFFFFF;
              }

              h1 {
                color: #263238;
                font-size: 22px;
                font-weight: 600;
                margin-bottom: 20px;
              }

              h2 {
                margin-top: 28px;
                margin-bottom: 12px;
                font-size: 16px;
                font-weight: 600;
                color: #263238;
              }

              .info {
                margin-bottom: 8px;
                color: #59636B;
                font-size: 12px;
              }

              .stats {
                margin: 20px 0;
                padding: 14px;
                background: #F1F3F4;
                border-radius: 6px;
              }

              .stats-title {
                font-size: 14px;
                font-weight: 600;
                margin-bottom: 10px;
              }

              .stats p {
                margin: 6px 0;
                font-size: 12px;
              }

              .chart-container {
                width: 100%;
                margin-top: 12px;
                margin-bottom: 12px;
              }

              .chart-container svg {
                display: block;
                width: 100%;
                height: auto;
              }

              .chart-empty {
                color: #59636B;
                font-size: 12px;
                padding: 20px 0;
              }

              .legend {
                display: flex;
                flex-wrap: wrap;
                gap: 16px;
                margin-top: 8px;
                font-size: 11px;
                color: #59636B;
              }

              .legend-item {
                display: inline-flex;
                align-items: center;
                gap: 5px;
              }

              .legend-color {
                display: inline-block;
                width: 10px;
                height: 10px;
                border-radius: 2px;
              }

              .legend-color.below {
                background: #F8E8E4;
              }

              .legend-color.target {
                background: #E8F0E8;
              }

              table {
                width: 100%;
                border-collapse: collapse;
                margin-top: 14px;
                font-size: 11px;
              }

              th, td {
                border: 1px solid #D5D9DC;
                padding: 8px;
                text-align: left;
              }

              th {
                background: #F1F3F4;
                color: #263238;
                font-weight: 600;
              }

              td {
                color: #37474F;
              }

              tr {
                page-break-inside: avoid;
              }

              .footer {
                margin-top: 24px;
                padding-top: 10px;
                border-top: 1px solid #D5D9DC;
                font-size: 10px;
                color: #7A858C;
              }
            </style>
          </head>
          <body>
            <h1>История измерений глюкозы</h1>

            <p class="info">Период: ${escapeHtml(periodLabel)}</p>
            <p class="info">Дата формирования: ${new Date().toLocaleDateString(
              'ru-RU',
            )}</p>
            <p class="info">Количество измерений: ${
              filteredMeasurements.length
            }</p>

            <div class="stats">
              <div class="stats-title">Статистика за период</div>
              <p>Среднее значение: <strong>${formatStatValue(
                averageGlucose,
              )}</strong> ммоль/л</p>
              <p>Минимальное значение: <strong>${formatStatValue(
                minGlucose,
              )}</strong> ммоль/л</p>
              <p>Максимальное значение: <strong>${formatStatValue(
                maxGlucose,
              )}</strong> ммоль/л</p>
            </div>

            <h2>Динамика глюкозы</h2>
            ${chartSvg}
            ${targetDescription}

            <h2>Список измерений</h2>
            <table>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Время</th>
                  <th>Глюкоза (ммоль/л)</th>
                  <th>Дополнительная информация</th>
                </tr>
              </thead>
              <tbody>${tableRows}</tbody>
            </table>

            <div class="footer">
              Отчёт сформирован приложением DiabetesMonitor.
            </div>
          </body>
        </html>
      `;

      const fileName = `glucose_history_${Date.now()}`;
      const pdf = await generatePDF({ html, fileName });

      if (!pdf.filePath) {
        throw new Error('PDF-файл не был создан.');
      }

      const savedFileName = `${fileName}.pdf`;
      const saved = await FileSaver.saveFile(
        pdf.filePath,
        savedFileName,
        'application/pdf',
      );

      if (saved) {
        Alert.alert(
          'Экспорт завершён',
          `PDF-файл ${savedFileName} сохранён на устройстве.`,
        );
      }
    } catch (error) {
      console.error('Ошибка экспорта PDF:', error);
      Alert.alert('Ошибка', 'Не удалось сформировать PDF-отчёт.');
    } finally {
      setIsExporting(false);
    }
  };

  // Открываем окно редактирования
  const handleEditPress = (measurement: GlucoseMeasurementData) => {
    setEditingMeasurement(measurement);
    setEditedValue(String(measurement.value));
    setSelectedTag(measurement.tag);

    setEditedBreadUnits(
      measurement.breadUnits !== null ? String(measurement.breadUnits) : '',
    );

    setEditedInsulinUnits(
      measurement.insulinUnits !== null ? String(measurement.insulinUnits) : '',
    );

    setSelectedInsulinType(measurement.insulinType);

    // Автоматически раскрываем блок, если у записи есть дополнительная информация
    setIsAdditionalInfoVisible(
      measurement.tag !== null ||
        measurement.breadUnits !== null ||
        measurement.insulinUnits !== null,
    );
  };

  // Сохраняем изменённое измерение и дополнительный контекст
  const handleSaveEdit = async () => {
    if (!editingMeasurement) {
      return;
    }

    const newValue = parseGlucoseValue(editedValue);

    if (newValue === null) {
      Alert.alert(
        'Некорректное значение',
        `Введите уровень глюкозы от ${MIN_GLUCOSE} до ${MAX_GLUCOSE} ммоль/л с точностью до одного знака после запятой.`,
      );
      return;
    }

    // Преобразуем необязательные значения в числа
    const parseOptionalNumber = (value: string): number | null => {
      if (value.trim() === '') {
        return null;
      }

      const parsed = Number(value.replace(',', '.'));

      return Number.isFinite(parsed) && parsed > 0 ? parsed : NaN;
    };

    const breadUnits = parseOptionalNumber(editedBreadUnits);
    const insulinUnits = parseOptionalNumber(editedInsulinUnits);

    if (Number.isNaN(breadUnits) || Number.isNaN(insulinUnits)) {
      Alert.alert(
        'Некорректные данные',
        'Количество ХЕ и инсулина должно быть положительным числом.',
      );
      return;
    }

    if (insulinUnits !== null && selectedInsulinType === null) {
      Alert.alert(
        'Не выбран тип инсулина',
        'Выберите короткий или пролонгированный инсулин.',
      );
      return;
    }

    const context: GlucoseMeasurementContext = {
      breadUnits,
      insulinUnits,
      insulinType: insulinUnits !== null ? selectedInsulinType : null,
    };

    try {
      setIsSaving(true);

      await updateGlucoseMeasurement(
        editingMeasurement.id,
        newValue,
        selectedTag,
        context,
      );

      // Обновляем данные на экране
      setMeasurements(currentMeasurements =>
        currentMeasurements.map(measurement =>
          measurement.id === editingMeasurement.id
            ? {
                ...measurement,
                value: newValue,
                tag: selectedTag,
                breadUnits,
                insulinUnits,
                insulinType: context.insulinType ?? null,
              }
            : measurement,
        ),
      );

      setEditingMeasurement(null);
      setEditedValue('');
      setIsAdditionalInfoVisible(false);
    } catch (error) {
      console.error('Ошибка изменения измерения:', error);
      Alert.alert('Ошибка', 'Не удалось изменить измерение.');
    } finally {
      setIsSaving(false);
    }
  };

  // Удаляем измерение
  const handleDelete = async (id: string) => {
    try {
      await deleteGlucoseMeasurement(id);

      setMeasurements(currentMeasurements =>
        currentMeasurements.filter(measurement => measurement.id !== id),
      );
    } catch (error) {
      console.error('Ошибка удаления измерения:', error);
      Alert.alert('Ошибка', 'Не удалось удалить измерение.');
    }
  };

  // Запрашиваем подтверждение удаления
  const handleDeletePress = (id: string) => {
    Alert.alert(
      'Удаление измерения',
      'Вы действительно хотите удалить эту запись?',
      [
        {
          text: 'Отмена',
          style: 'cancel',
        },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            void handleDelete(id);
          },
        },
      ],
    );
  };

  // Отображаем отдельную запись
  const renderMeasurement = ({ item }: { item: GlucoseMeasurementData }) => {
    const formattedValue = item.value.toLocaleString('ru-RU', {
      maximumFractionDigits: 2,
    });

    const formattedDate = item.measuredAt.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const formattedTime = item.measuredAt.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return (
      <Card className="mb-3">
        <View className="flex-row items-center justify-between">
          <View>
            <Text variant="body" className="font-semibold">
              {formattedDate}
            </Text>

            <View className="mt-2">
              <Badge variant="outline">{getGlucoseTagLabel(item.tag)}</Badge>
            </View>

            <Text variant="secondary" className="mt-1">
              {formattedTime}
            </Text>
          </View>

          <RNText className="text-2xl font-bold text-primary">
            {formattedValue}
            <RNText className="text-sm font-normal text-textSecondary">
              {' '}
              ммоль/л
            </RNText>
          </RNText>
        </View>

        {/* Дополнительная информация */}
        {(item.breadUnits !== null || item.insulinUnits !== null) && (
          <View className="mt-4 gap-2 rounded-xl bg-surface p-3">
            {item.breadUnits !== null && (
              <View className="flex-row items-center justify-between">
                <RNText className="text-sm text-textSecondary">Питание</RNText>

                <Badge variant="secondary">
                  {item.breadUnits.toLocaleString('ru-RU')} ХЕ
                </Badge>
              </View>
            )}

            {item.insulinUnits !== null && (
              <View className="flex-row items-center justify-between">
                <RNText className="text-sm text-textSecondary">Инсулин</RNText>

                <Badge variant="secondary">
                  {item.insulinUnits.toLocaleString('ru-RU')} ЕД
                  {' · '}
                  {item.insulinType === 'short'
                    ? 'Короткий'
                    : 'Пролонгированный'}
                </Badge>
              </View>
            )}
          </View>
        )}

        <View className="mt-4 flex-row gap-3">
          <Pressable
            className="flex-1 items-center rounded-xl bg-primary/10 py-3"
            onPress={() => handleEditPress(item)}
            accessibilityRole="button"
            accessibilityLabel="Изменить измерение"
          >
            <RNText className="font-semibold text-primary">Изменить</RNText>
          </Pressable>

          <Pressable
            className="flex-1 items-center rounded-xl bg-red-100 py-3"
            onPress={() => handleDeletePress(item.id)}
            accessibilityRole="button"
            accessibilityLabel="Удалить измерение"
          >
            <RNText className="font-semibold text-red-600">Удалить</RNText>
          </Pressable>
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <StatusBar barStyle="dark-content" />

      <View className="flex-1 px-6 pt-4">
        {/* Основной список с заголовком, статистикой и графиком */}
        <FlatList
          data={filteredMeasurements}
          renderItem={renderMeasurement}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: 24,
          }}
          ListHeaderComponent={
            <View>
              {/* Заголовок */}
              <RNText className="text-[26px] font-bold text-primary">
                История измерений
              </RNText>

              <Text variant="secondary" className="mt-2 mb-6 text-base">
                Все сохранённые измерения глюкозы
              </Text>

              {/* Кнопки фильтрации */}
              <View className="mb-6 flex-row flex-wrap gap-2">
                {filterOptions.map(option => {
                  const isSelected = selectedFilter === option.value;

                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => setSelectedFilter(option.value)}
                      className={`rounded-xl px-4 py-2 ${
                        isSelected ? 'bg-primary' : 'bg-gray-100'
                      }`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <RNText
                        className={`font-semibold ${
                          isSelected ? 'text-white' : 'text-textSecondary'
                        }`}
                      >
                        {option.label}
                      </RNText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Статистика */}
              <Text variant="body" className="mb-3 font-semibold">
                Статистика за период
              </Text>

              <View className="mb-3 flex-row gap-3">
                <Card className="flex-1">
                  <Text variant="secondary">Среднее</Text>

                  <RNText className="mt-2 text-2xl font-bold text-primary">
                    {formatStatValue(averageGlucose)}
                  </RNText>

                  <Text variant="caption">ммоль/л</Text>
                </Card>

                <Card className="flex-1">
                  <Text variant="secondary">Измерений</Text>

                  <RNText className="mt-2 text-2xl font-bold text-primary">
                    {filteredMeasurements.length}
                  </RNText>

                  <Text variant="caption">записей</Text>
                </Card>
              </View>

              <View className="mb-6 flex-row gap-3">
                <Card className="flex-1">
                  <Text variant="secondary">Минимум</Text>

                  <RNText className="mt-2 text-2xl font-bold text-primary">
                    {formatStatValue(minGlucose)}
                  </RNText>

                  <Text variant="caption">ммоль/л</Text>
                </Card>

                <Card className="flex-1">
                  <Text variant="secondary">Максимум</Text>

                  <RNText className="mt-2 text-2xl font-bold text-primary">
                    {formatStatValue(maxGlucose)}
                  </RNText>

                  <Text variant="caption">ммоль/л</Text>
                </Card>
              </View>

              {/* График */}
              <Text variant="body" className="mb-3 font-semibold">
                Динамика глюкозы
              </Text>

              <Card className="mb-6">
                <GlucoseChart
                  data={chartData}
                  targetMin={targetRange.targetMin}
                  targetMax={targetRange.targetMax}
                  isToday={selectedFilter === 'today'}
                />
              </Card>

              {/* Экспорт истории */}
              <View className="mb-6">
                <Text variant="body" className="mb-3 font-semibold">
                  Экспорт истории
                </Text>

                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <Button
                      title={isExporting ? 'Подготовка...' : 'Экспорт PDF'}
                      onPress={handleExportPDF}
                      disabled={
                        isExporting || filteredMeasurements.length === 0
                      }
                    />
                  </View>

                  <View className="flex-1">
                    <Button
                      title={isExporting ? 'Подготовка...' : 'Экспорт CSV'}
                      onPress={handleExportCSV}
                      disabled={
                        isExporting || filteredMeasurements.length === 0
                      }
                    />
                  </View>
                </View>
              </View>

              {/* Оценка риска гипогликемии */}
              <GlucosePredictionCard />

              {/* Заголовок списка */}
              <Text variant="body" className="mb-3 font-semibold">
                Измерения
              </Text>
            </View>
          }
          ListEmptyComponent={
            <Card>
              {isLoading ? (
                <Text variant="secondary">Загрузка истории...</Text>
              ) : (
                <>
                  <Text variant="body" className="font-semibold">
                    {measurements.length === 0
                      ? 'История пока пуста'
                      : 'За выбранный период измерений нет'}
                  </Text>

                  <Text variant="secondary" className="mt-2">
                    {measurements.length === 0
                      ? 'Добавленные измерения будут отображаться здесь.'
                      : 'Попробуйте выбрать другой период.'}
                  </Text>
                </>
              )}
            </Card>
          }
        />
      </View>

      {/* Окно редактирования */}
      <Modal
        visible={editingMeasurement !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isSaving) {
            setEditingMeasurement(null);
            setIsAdditionalInfoVisible(false);
          }
        }}
      >
        <View className="flex-1 items-center justify-center bg-black/40 p-6">
          <ScrollView
            className="w-full"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="w-full rounded-2xl bg-white p-6">
              <RNText className="text-xl font-bold text-text">
                Изменение измерения
              </RNText>

              <Text variant="secondary" className="mt-2">
                Введите новое значение глюкозы
              </Text>

              {/* Уровень глюкозы */}
              <TextInput
                className="mt-5 rounded-xl border border-border px-4 py-3 text-lg text-text"
                value={editedValue}
                onChangeText={text =>
                  setEditedValue(sanitizeGlucoseInput(text))
                }
                keyboardType="decimal-pad"
                maxLength={5}
                placeholder="Например, 5.6"
                placeholderTextColor="#9CA3AF"
                editable={!isSaving}
                autoFocus
              />

              <Text variant="secondary" className="mt-2">
                Единица измерения: ммоль/л
              </Text>

              {/* Дополнительная информация */}
              <View className="mt-5">
                <Pressable
                  onPress={() =>
                    setIsAdditionalInfoVisible(current => !current)
                  }
                  disabled={isSaving}
                  className="flex-row items-center justify-between rounded-xl bg-surface p-4"
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isAdditionalInfoVisible }}
                  accessibilityLabel="Дополнительная информация"
                >
                  <View className="flex-1">
                    <RNText className="font-semibold text-text">
                      Дополнительная информация
                    </RNText>

                    <RNText className="mt-1 text-sm text-textSecondary">
                      Контекст, питание и инсулин
                    </RNText>
                  </View>

                  <ChevronDown
                    size={20}
                    color="#64748B"
                    style={{
                      transform: [
                        {
                          rotate: isAdditionalInfoVisible ? '180deg' : '0deg',
                        },
                      ],
                    }}
                  />
                </Pressable>

                {isAdditionalInfoVisible && (
                  <View className="mt-4">
                    {/* Контекст измерения */}
                    <View>
                      <RNText className="mb-3 font-semibold text-text">
                        Контекст измерения
                      </RNText>

                      <View className="flex-row flex-wrap gap-2">
                        {[
                          { label: 'До еды', value: 'before_meal' },
                          { label: 'После еды', value: 'after_meal' },
                          { label: 'Перед сном', value: 'before_sleep' },
                        ].map(option => {
                          const isSelected = selectedTag === option.value;

                          return (
                            <Pressable
                              key={option.value}
                              onPress={() =>
                                setSelectedTag(
                                  isSelected
                                    ? null
                                    : (option.value as GlucoseMeasurementTag),
                                )
                              }
                              disabled={isSaving}
                              className={`rounded-xl border px-3 py-2 ${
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

                      <RNText className="mt-2 text-sm text-textSecondary">
                        Повторное нажатие снимает выбор.
                      </RNText>
                    </View>

                    {/* Количество ХЕ */}
                    <View className="mt-5">
                      <RNText className="mb-2 font-semibold text-text">
                        Количество ХЕ
                      </RNText>

                      <TextInput
                        className="rounded-xl border border-border px-4 py-3 text-base text-text"
                        value={editedBreadUnits}
                        onChangeText={setEditedBreadUnits}
                        keyboardType="decimal-pad"
                        placeholder="Например, 3.5"
                        placeholderTextColor="#9CA3AF"
                        editable={!isSaving}
                      />

                      <RNText className="mt-1 text-sm text-textSecondary">
                        Оставьте пустым, если информация о питании отсутствует.
                      </RNText>
                    </View>

                    {/* Количество инсулина */}
                    <View className="mt-5">
                      <RNText className="mb-2 font-semibold text-text">
                        Количество инсулина (ЕД)
                      </RNText>

                      <TextInput
                        className="rounded-xl border border-border px-4 py-3 text-base text-text"
                        value={editedInsulinUnits}
                        onChangeText={setEditedInsulinUnits}
                        keyboardType="decimal-pad"
                        placeholder="Например, 4"
                        placeholderTextColor="#9CA3AF"
                        editable={!isSaving}
                      />

                      <RNText className="mt-1 text-sm text-textSecondary">
                        Оставьте пустым, если информация об инсулине
                        отсутствует.
                      </RNText>
                    </View>

                    {/* Тип инсулина */}
                    <View className="mt-5">
                      <RNText className="mb-3 font-semibold text-text">
                        Тип инсулина
                      </RNText>

                      <View className="flex-row flex-wrap gap-2">
                        {[
                          { label: 'Короткий', value: 'short' },
                          { label: 'Пролонгированный', value: 'prolonged' },
                        ].map(option => {
                          const isSelected =
                            selectedInsulinType === option.value;

                          return (
                            <Pressable
                              key={option.value}
                              onPress={() =>
                                setSelectedInsulinType(
                                  option.value as InsulinType,
                                )
                              }
                              disabled={isSaving}
                              className={`rounded-xl border px-3 py-2 ${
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

                      <RNText className="mt-2 text-sm text-textSecondary">
                        Тип необходимо выбрать, если указано количество
                        инсулина.
                      </RNText>
                    </View>
                  </View>
                )}
              </View>

              {/* Кнопки */}
              <View className="mt-6 gap-3">
                <Button
                  title={isSaving ? 'Сохранение...' : 'Сохранить'}
                  onPress={handleSaveEdit}
                  disabled={isSaving}
                />

                <Button
                  title="Отмена"
                  variant="secondary"
                  onPress={() => {
                    setEditingMeasurement(null);
                    setIsAdditionalInfoVisible(false);
                  }}
                  disabled={isSaving}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default HistoryScreen;
