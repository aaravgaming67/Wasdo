import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyCWmnGlo3wFJ7-H3WLOKoJKK4A295QXITg',
  authDomain: 'wasdo-ff2b2.firebaseapp.com',
  projectId: 'wasdo-ff2b2',
  storageBucket: 'wasdo-ff2b2.firebasestorage.app',
  messagingSenderId: '820838137311',
  appId: '1:820838137311:web:97b7202b9d56e2858f986a',
  measurementId: 'G-Y0Q3YX8WYF',
};

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

let analyticsInstance: Analytics | null = null;

if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        analyticsInstance = getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics is optional in restricted preview contexts.
    });
}

export function getWasdoAnalytics(): Analytics | null {
  return analyticsInstance;
}
