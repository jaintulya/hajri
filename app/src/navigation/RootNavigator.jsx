import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { ScreenContainer } from '../components/ScreenContainer';
import { ErrorState, LoadingState } from '../components/StatusViews';
import { LoginScreen } from '../screens/LoginScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { ButtonsPreviewScreen } from '../screens/ButtonsPreviewScreen';
import { TodayScreen } from '../screens/TodayScreen';
import { WorkersScreen } from '../screens/WorkersScreen';
import { WorkerFormScreen } from '../screens/WorkerFormScreen';
import { WorkerDetailScreen } from '../screens/WorkerDetailScreen';
import { MarkPaidScreen } from '../screens/MarkPaidScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

const AuthStack = createNativeStackNavigator();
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
          height: (type.caption > 15 ? 78 : 74) + insets.bottom,
          paddingTop: 4,
          paddingBottom: Math.max(6, insets.bottom),
          elevation: 0,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.semiBold,
          fontSize: type.caption,
          lineHeight: type.caption + 4,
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
  const { user, token, bootstrapping, bootSlow, bootError, retrySession, logout } = useAuth();

  if (bootstrapping) {
    return (
      <ScreenContainer>
        <LoadingState message={bootSlow ? t.common.connectingSlow : t.auth.checkingSession} />
      </ScreenContainer>
    );
  }

  if (!user && bootError) {
    return (
      <ScreenContainer>
        <ErrorState
          message={bootError}
          onRetry={retrySession}
          secondaryLabel={t.settings.logoutButton}
          onSecondary={logout}
        />
      </ScreenContainer>
    );
  }

  const stackHeaderOptions = {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: COLORS.surfaceElevated },
    headerTintColor: COLORS.ink,
    headerTitleStyle: { fontFamily: fonts.bold, fontSize: type.title },
  };

  return (
    <NavigationContainer>
      {user ? (
        <AppStack.Navigator
          key={user.id}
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
          <AppStack.Screen name="ButtonsPreview" component={ButtonsPreviewScreen} />
        </AppStack.Navigator>
      ) : (
        <AuthStack.Navigator
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: COLORS.background },
          }}
        >
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen name="ButtonsPreview" component={ButtonsPreviewScreen} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
}
