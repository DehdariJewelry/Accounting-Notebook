/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;
declare const __APP_BUILD_ID__: string;
declare const __APP_BUILD_TIME__: string;
declare const __DEV_PWA_ENABLED__: boolean;
declare const __APP_RELEASE_NOTES__: import('./types/releaseNotes').ReleaseNoteEntry[];
