import { createAuthClient } from '@neon/auth';

const isNativeApp = Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());

export const NEON_AUTH_URL = isNativeApp
  ? 'https://raeflow.onrender.com/api/neon-auth'
  : import.meta.env.VITE_NEON_AUTH_URL ||
    'https://ep-lively-frost-brr31mjb.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth';

export const authClient = createAuthClient(NEON_AUTH_URL);
