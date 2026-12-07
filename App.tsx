import './global.css';

import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppNavigator from './src/navigation/AppNavigator';
import { initializePatient } from './src/services/patientService';

function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [initializationError, setInitializationError] = useState(false);

  useEffect(() => {
    const initializeApp = async () => {
      try {
        await initializePatient();

        console.log('Профиль пациента инициализирован');

        setIsInitialized(true);
      } catch (error) {
        console.error('Ошибка инициализации профиля:', error);
        setInitializationError(true);
      }
    };

    initializeApp();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {initializationError ? (
          <View className="flex-1 items-center justify-center bg-background p-6">
            <Text className="text-center text-text">
              Не удалось инициализировать профиль пациента. Перезапустите
              приложение.
            </Text>
          </View>
        ) : !isInitialized ? (
          <View className="flex-1 items-center justify-center bg-background">
            <ActivityIndicator size="large" />
            <Text className="mt-4 text-textSecondary">
              Подготовка приложения...
            </Text>
          </View>
        ) : (
          <NavigationContainer>
            <AppNavigator />
          </NavigationContainer>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default App;
