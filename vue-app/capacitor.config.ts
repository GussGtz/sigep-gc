import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId:   'com.glasscaribe.conductor',
  appName: 'Tarseo',
  webDir:  'dist',

  android: {
    allowMixedContent:             false,
    captureInput:                  true,
    webContentsDebuggingEnabled:   false
  },

  plugins: {
    // CapacitorHttp: intercepta TODOS los XHR/fetch del WebView y los redirige
    // por el stack HTTP nativo de Android → sin CORS, sin preflight OPTIONS.
    CapacitorHttp: {
      enabled: true
    },

    // Configuración del plugin de GPS nativo en background
    BackgroundGeolocation: {
      backgroundMessage:  'Tarseo está usando tu ubicación para el seguimiento de entregas',
      backgroundTitle:    'Tarseo — GPS activo',
      requestPermissions: true
    }
  }
}

export default config
