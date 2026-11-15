import { createNativeStackNavigator } from '@react-navigation/native-stack';

import DashboardScreen from '../screens/DashboardScreen';
import AddGlucoseScreen from '../screens/AddGlucoseScreen';
import HistoryScreen from '../screens/HistoryScreen';
import ProfileScreen from '../screens/ProfileScreen';

import { RootStackParamList } from './types';
import colors from '../theme/colors';

const Stack = createNativeStackNavigator<RootStackParamList>();

function AppNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Dashboard"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.primary,
        headerTitleStyle: {
          fontWeight: '600',
        },
        contentStyle: {
          backgroundColor: colors.contentBackground,
        },
      }}
    >
      <Stack.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'DiabetesMonitor',
          headerShown: false,
        }}
      />

      <Stack.Screen
        name="AddGlucose"
        component={AddGlucoseScreen}
        options={{
          title: 'Новое измерение',
          headerBackTitle: 'Назад',
        }}
      />

      <Stack.Screen
        name="History"
        component={HistoryScreen}
        options={{
          title: 'История измерений',
          headerBackTitle: 'Назад',
        }}
      />

      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Профиль',
          headerBackTitle: 'Назад',
        }}
      />
    </Stack.Navigator>
  );
}

export default AppNavigator;
