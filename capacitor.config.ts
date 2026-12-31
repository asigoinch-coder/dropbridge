import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.asigoinch.dropbridge',
  appName: 'Dropbridge',
  webDir: 'dist',
  android: {
    backgroundColor: '#070b14',
    allowMixedContent: false
  }
};

export default config;
