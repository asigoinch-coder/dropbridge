import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.asigam30.dropbridge',
  appName: 'Dropbridge',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#070b14',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false
  }
};

export default config;
