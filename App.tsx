import './global.css';

import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppNavigator from './src/navigation/AppNavigator';

import { useEffect } from 'react';
import { database } from './src/storage/database';

function App() {
  console.log('APP COMPONENT STARTED');

  useEffect(() => {
    const checkDatabase = async () => {
      try {
        const measurements = await database
          .get('glucose_measurements')
          .query()
          .fetch();

        const meals = await database.get('meals').query().fetch();

        const insulinDoses = await database
          .get('insulin_doses')
          .query()
          .fetch();

        console.log('===== DATABASE DIAGNOSTICS =====');
        console.log('Измерения:', measurements.length);
        console.log('Приёмы пищи:', meals.length);
        console.log('Записи инсулина:', insulinDoses.length);
        console.log('================================');
      } catch (error) {
        console.error('Ошибка проверки БД:', error);
      }
    };

    checkDatabase();
  }, []);

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <AppNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

export default App;
