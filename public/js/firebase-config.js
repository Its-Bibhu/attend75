/**
 * Firebase Web App configuration.
 *
 * To enable Google Sign-In & Cloud Firestore sync:
 * 1. Go to https://console.firebase.google.com/ and open your project.
 * 2. Project Settings -> General -> Your apps -> Web app (</>).
 * 3. Replace each placeholder value below with the real value from Firebase.
 *
 * Until replaced, Attend75 runs cleanly in Local Demo Mode (saved on this device).
 */
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

const PLACEHOLDER_MARKERS = ['YOUR_', 'REPLACE_ME', 'EXAMPLE'];

/**
 * Returns true only when real Firebase credentials have been filled in.
 */
export function isFirebaseConfigured() {
  const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
  return required.every((key) => {
    const val = firebaseConfig[key];
    if (typeof val !== 'string') return false;
    const trimmed = val.trim();
    if (!trimmed) return false;
    return !PLACEHOLDER_MARKERS.some((marker) => trimmed.includes(marker));
  });
}
