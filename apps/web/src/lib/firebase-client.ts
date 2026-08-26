'use client';

import { type FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, connectAuthEmulator, getAuth } from 'firebase/auth';

/**
 * Firebase client SDK, browser-side only.
 *
 * Everything here is public by design: Firebase client config identifies the
 * project, it does not authorize anything. Access control lives server-side,
 * and Firestore denies direct client access entirely (see firestore.rules).
 *
 * The client SDK is used for exactly one thing — signing the user in to obtain
 * an ID token, which is immediately exchanged for an httpOnly session cookie.
 */

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'pulseos-local',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};

let app: FirebaseApp | undefined;
let auth: Auth | undefined;

export function getFirebaseAuthClient(): Auth {
  app ??= getApps()[0] ?? initializeApp(config);

  if (auth === undefined) {
    auth = getAuth(app);

    const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;

    if (emulatorHost !== undefined && emulatorHost.length > 0) {
      connectAuthEmulator(auth, `http://${emulatorHost}`, { disableWarnings: true });
    }
  }

  return auth;
}
