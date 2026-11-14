import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StatusBar,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  deleteGlucoseMeasurement,
  getGlucoseMeasurements,
  updateGlucoseMeasurement,
  type GlucoseMeasurementData,
  type GlucoseMeasurementTag,
} from '../services/glucoseService';

import {
  MAX_GLUCOSE,
  MIN_GLUCOSE,
  parseGlucoseValue,
  sanitizeGlucoseInput,
} from '../utils/glucoseValidation';

import { getGlucoseTagLabel } from '../utils/glucoseLabels';

import { Button, Card, Text } from '../components/ui';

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

  const [editingMeasurement, setEditingMeasurement] =
    useState<GlucoseMeasurementData | null>(null);
  const [editedValue, setEditedValue] = useState('');
  const [selectedTag, setSelectedTag] = useState<GlucoseMeasurementTag | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const [selectedFilter, setSelectedFilter] = useState<HistoryFilter>('all');

  // Загружаем историю при каждом открытии экрана
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      setIsLoading(true);

      getGlucoseMeasurements()
        .then(data => {
          if (isActive) {
            setMeasurements(data);
          }
        })
        .catch(error => {
          console.error('Ошибка загрузки истории:', error);

          if (isActive) {
            Alert.alert('Ошибка', 'Не удалось загрузить историю измерений.');
          }
        })
        .finally(() => {
          if (isActive) {
            setIsLoading(false);
          }
        });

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

  // Открываем окно редактирования
  const handleEditPress = (measurement: GlucoseMeasurementData) => {
    setEditingMeasurement(measurement);
    setEditedValue(String(measurement.value));
    setSelectedTag(measurement.tag);
  };

  // Сохраняем изменённое значение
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

    try {
      setIsSaving(true);

      await updateGlucoseMeasurement(
        editingMeasurement.id,
        newValue,
        selectedTag,
      );

      setMeasurements(currentMeasurements =>
        currentMeasurements.map(measurement =>
          measurement.id === editingMeasurement.id
            ? {
                ...measurement,
                value: newValue,
                tag: selectedTag,
              }
            : measurement,
        ),
      );

      setEditingMeasurement(null);
      setEditedValue('');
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

            <Text variant="secondary" className="mt-2">
              Контекст: {getGlucoseTagLabel(item.tag)}
            </Text>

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

                <RNText className="font-semibold text-text">
                  {item.breadUnits.toLocaleString('ru-RU')} ХЕ
                </RNText>
              </View>
            )}

            {item.insulinUnits !== null && (
              <View className="flex-row items-center justify-between">
                <RNText className="text-sm text-textSecondary">Инсулин</RNText>

                <RNText className="font-semibold text-text">
                  {item.insulinUnits.toLocaleString('ru-RU')} ЕД
                  {' · '}
                  {item.insulinType === 'short'
                    ? 'Короткий'
                    : 'Пролонгированный'}
                </RNText>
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
    <SafeAreaView className="screen">
      <StatusBar barStyle="dark-content" />

      <View className="flex-1 p-6">
        <RNText className="text-[26px] font-bold text-primary">
          История измерений
        </RNText>

        <Text variant="secondary" className="mt-2 mb-6 text-base">
          Все сохранённые измерения глюкозы
        </Text>

        {/* Кнопки фильтрации */}
        <View className="mb-5 flex-row flex-wrap gap-2">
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

        {/* Список измерений */}
        {isLoading ? (
          <Text variant="secondary">Загрузка истории...</Text>
        ) : filteredMeasurements.length === 0 ? (
          <Card>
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
          </Card>
        ) : (
          <FlatList
            data={filteredMeasurements}
            renderItem={renderMeasurement}
            keyExtractor={item => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 24 }}
          />
        )}
      </View>

      {/* Окно редактирования */}
      <Modal
        visible={editingMeasurement !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingMeasurement(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/40 p-6">
          <View className="w-full rounded-2xl bg-white p-6">
            <RNText className="text-xl font-bold text-text">
              Изменение измерения
            </RNText>

            <Text variant="secondary" className="mt-2">
              Введите новое значение глюкозы
            </Text>

            <TextInput
              className="mt-5 rounded-xl border border-border px-4 py-3 text-lg text-text"
              value={editedValue}
              onChangeText={text => setEditedValue(sanitizeGlucoseInput(text))}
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

            <View className="mt-5">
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

            <View className="mt-6 gap-3">
              <Button
                title={isSaving ? 'Сохранение...' : 'Сохранить'}
                onPress={handleSaveEdit}
                disabled={isSaving}
              />

              <Button
                title="Отмена"
                variant="secondary"
                onPress={() => setEditingMeasurement(null)}
                disabled={isSaving}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default HistoryScreen;
