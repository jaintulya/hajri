import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  Mukta_400Regular,
  Mukta_500Medium,
  Mukta_600SemiBold,
  Mukta_700Bold,
} from '@expo-google-fonts/mukta';
import {
  MuktaVaani_400Regular,
  MuktaVaani_500Medium,
  MuktaVaani_600SemiBold,
  MuktaVaani_700Bold,
} from '@expo-google-fonts/mukta-vaani';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { COLORS } from './src/theme';
import { LanguageProvider } from './src/context/LanguageContext';
import { ConfirmProvider } from './src/context/ConfirmContext';
import { AuthProvider } from './src/context/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  const [fontsLoaded] = useFonts({
    Mukta_400Regular,
    Mukta_500Medium,
    Mukta_600SemiBold,
    Mukta_700Bold,
    MuktaVaani_400Regular,
    MuktaVaani_500Medium,
    MuktaVaani_600SemiBold,
    MuktaVaani_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <ConfirmProvider>
          <AuthProvider>
            <StatusBar style="dark" backgroundColor={COLORS.background} />
            <RootNavigator />
          </AuthProvider>
        </ConfirmProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
