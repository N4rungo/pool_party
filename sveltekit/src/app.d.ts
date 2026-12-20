/// <reference types="@unplugin-pwa/core/vanillajs" />
// Constantes injectées au build par Vite (voir `define` dans vite.config.js).
declare const __APP_VERSION__: string;
/** true dans l'appli Android (Capacitor), false sur le web. */
declare const __NATIVE_APP__: boolean;
