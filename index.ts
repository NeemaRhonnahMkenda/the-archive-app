// index.ts
// The app's starting file. Loads Expo Router (the app itself), then, on Android, registers
// the home-screen widgets so Android can ask the app to draw them, even when it's closed.
// Registering is safe everywhere: it only sets up a background task, and Expo Go never runs it.

import "expo-router/entry";
import { Platform } from "react-native";

if (Platform.OS === "android") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const {
      registerWidgetTaskHandler,
    } = require("react-native-android-widget");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { widgetTaskHandler } = require("./src/widgets/widget-task-handler");
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch (e) {
    console.warn("Widgets not registered:", (e as Error).message);
  }
}
