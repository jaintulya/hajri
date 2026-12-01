import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, RADII, SHADOW, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { triggerLightHaptic } from '../utils/feedback';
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

function FloatingTabBar({ state, descriptors, navigation }) {
  const { fonts, language, type } = useLanguage();
  const insets = useSafeAreaInsets();
  const labelSize = Math.min(17, Math.max(14, type.label));

  return (
    <View
      style={[
        styles.tabFooter,
        { paddingBottom: Math.max(12, insets.bottom) },
      ]}
    >
      <View style={[styles.floatingPill, SHADOW.floating]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            options.tabBarLabel !== undefined
              ? options.tabBarLabel
              : options.title !== undefined
                ? options.title
                : route.name;
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              triggerLightHaptic();
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={isFocused ? { selected: true } : {}}
              style={({ pressed }) => [
                styles.tabBtn,
                isFocused && styles.tabBtnActive,
                { opacity: !isFocused && pressed ? 0.78 : 1 },
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                style={{
                  fontSize: labelSize,
                  lineHeight: getLineHeight(labelSize, language),
                  fontFamily: isFocused ? fonts.bold : fonts.medium,
                  color: isFocused ? COLORS.primary : COLORS.textOnBlue,
                  textAlign: 'center',
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MainTabs() {
  const { t } = useLanguage();

  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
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
    headerStyle: { backgroundColor: COLORS.primary },
    headerTintColor: COLORS.textOnBlue,
    headerTitleStyle: { fontFamily: fonts.bold, fontSize: type.title },
  };

  return (
    <NavigationContainer>
      {user ? (
        <AppStack.Navigator
          key={user.id}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: COLORS.page },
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
            contentStyle: { backgroundColor: COLORS.primary },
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

const styles = StyleSheet.create({
  tabFooter: {
    backgroundColor: COLORS.page,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  floatingPill: {
    minHeight: 64,
    padding: 8,
    borderRadius: RADII.nav,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.surface,
  },
});
