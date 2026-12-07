import { useCallback, useState } from 'react';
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
