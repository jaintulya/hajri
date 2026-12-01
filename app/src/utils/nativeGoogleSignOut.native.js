import { TurboModuleRegistry } from 'react-native';

export async function signOutNativeGoogle() {
  if (!TurboModuleRegistry.get('RNGoogleSignin')) {
    return;
  }
  try {
    const { GoogleSignin } = require('@react-native-google-signin/google-signin');
    await GoogleSignin.signOut();
  } catch {
    // Ignore if user signed in with PIN or no cached Google session exists.
  }
}
