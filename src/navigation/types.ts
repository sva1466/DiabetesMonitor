import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

// Маршруты нижней панели навигации
export type MainTabParamList = {
  Dashboard: undefined;
  History: undefined;
  Profile: undefined;
};

// Маршруты основного Stack Navigator
export type RootStackParamList = {
  MainTabs: undefined;
  AddGlucose: undefined;
};

// Общие типы для экранов вкладок.
// Позволяют переходить как между вкладками, так и к AddGlucose.
export type DashboardScreenProps = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Dashboard'>,
  NativeStackScreenProps<RootStackParamList>
>;

export type HistoryScreenProps = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'History'>,
  NativeStackScreenProps<RootStackParamList>
>;

export type ProfileScreenProps = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Profile'>,
  NativeStackScreenProps<RootStackParamList>
>;
