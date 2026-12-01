export async function waitForRestoredFirebaseUser() {
  return null;
}

export function subscribeFirebaseAuthState() {
  return () => {};
}

export async function getFreshFirebaseIdToken() {
  return null;
}

export async function signOutNativeFirebaseGoogle() {
  // No-op on web; browser sessions stay explicit.
}
