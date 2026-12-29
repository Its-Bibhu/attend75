// Firebase Web Configuration — generated for project attend75-bibhu-26-4717d
export const firebaseConfig = {
  apiKey: "AIzaSyCYVlZaeZcZVuls3NiLpxgBVV1ua5NjQL8",
  authDomain: "attend75-bibhu-26-4717d.firebaseapp.com",
  projectId: "attend75-bibhu-26-4717d",
  storageBucket: "attend75-bibhu-26-4717d.firebasestorage.app",
  messagingSenderId: "1014795130394",
  appId: "1:1014795130394:web:f406b622ad182a28bce3a3"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig &&
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("YOUR_")
  );
}