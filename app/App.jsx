import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  AnekLatin_400Regular,
  AnekLatin_500Medium,
  AnekLatin_600SemiBold,
  AnekLatin_700Bold,
  AnekLatin_800ExtraBold,
} from '@expo-google-fonts/anek-latin';
import {
  AnekDevanagari_400Regular,
  AnekDevanagari_500Medium,
  AnekDevanagari_600SemiBold,
  AnekDevanagari_700Bold,
  AnekDevanagari_800ExtraBold,
} from '@expo-google-fonts/anek-devanagari';
import {
  AnekGujarati_400Regular,
  AnekGujarati_500Medium,
  AnekGujarati_600SemiBold,
  AnekGujarati_700Bold,
  AnekGujarati_800ExtraBold,
} from '@expo-google-fonts/anek-gujarati';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { COLORS } from './src/theme';
import { LanguageProvider } from './src/context/LanguageContext';
import { ConfirmProvider } from './src/context/ConfirmContext';
import { AuthProvider } from './src/context/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    AnekLatin_400Regular,
    AnekLatin_500Medium,
    AnekLatin_600SemiBold,
    AnekLatin_700Bold,
    AnekLatin_800ExtraBold,
    AnekDevanagari_400Regular,
    AnekDevanagari_500Medium,
    AnekDevanagari_600SemiBold,
    AnekDevanagari_700Bold,
    AnekDevanagari_800ExtraBold,
    AnekGujarati_400Regular,
    AnekGujarati_500Medium,
    AnekGujarati_600SemiBold,
    AnekGujarati_700Bold,
    AnekGujarati_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={COLORS.marigold} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <ConfirmProvider>
          <AuthProvider>
            <StatusBar style="light" backgroundColor={COLORS.primary} />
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
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
