import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.paca.app',
  appName: 'PACA',
  webDir: 'public',
  server: {
    url: 'https://paca-two.vercel.app/mobile',
    cleartext: false
  }
};

export default config;
