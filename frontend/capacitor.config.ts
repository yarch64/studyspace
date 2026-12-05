import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.studyspace.app",
  appName: "STUDYSPACE",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#111318",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
  },
};

export default config;
