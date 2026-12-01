import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { TodayScreen } from '../screens/TodayScreen';
import { WorkersScreen } from '../screens/WorkersScreen';
import { WorkerFormScreen } from '../screens/WorkerFormScreen';
import { WorkerDetailScreen } from '../screens/WorkerDetailScreen';
import { MarkPaidScreen } from '../screens/MarkPaidScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

const AppStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { t, fonts, type } = useLanguage();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.mutedInk,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          minHeight: 62 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(8, insets.bottom),
          elevation: 6,
          shadowColor: COLORS.ink,
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 6,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.semiBold,
          fontSize: type.caption,
          marginBottom: 2,
        },
        tabBarIcon: ({ color, size }) => {
          let name = 'fact-check';
          if (route.name === 'WorkersTab') name = 'people';
          else if (route.name === 'SettingsTab') name = 'settings';
          return <MaterialIcons name={name} size={size || 24} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="TodayTab"
        component={TodayScreen}
        options={{ tabBarLabel: t.tabs.today }}
      />
      <Tab.Screen
        name="WorkersTab"
        component={WorkersScreen}
        options={{ tabBarLabel: t.tabs.workers }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsScreen}
        options={{ tabBarLabel: t.tabs.settings }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { t, fonts, type } = useLanguage();

  const stackHeaderOptions = {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: COLORS.surfaceElevated },
    headerTintColor: COLORS.ink,
    headerTitleStyle: { fontFamily: fonts.bold, fontSize: type.title },
  };

  return (
    <NavigationContainer>
      <AppStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <AppStack.Screen name="MainTabs" component={MainTabs} />
        <AppStack.Screen
          name="WorkerForm"
          component={WorkerFormScreen}
          options={stackHeaderOptions}
        />
        <AppStack.Screen
          name="WorkerDetail"
          component={WorkerDetailScreen}
          options={{
            ...stackHeaderOptions,
            title: t.workerDetail.title,
          }}
        />
        <AppStack.Screen
          name="MarkPaid"
          component={MarkPaidScreen}
          options={{
            ...stackHeaderOptions,
            title: t.markPaid.title,
          }}
        />
      </AppStack.Navigator>
    </NavigationContainer>
  );
}
