/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADS_ENABLED?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_START?: string;
  readonly VITE_ADSENSE_SLOT_RESULT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
