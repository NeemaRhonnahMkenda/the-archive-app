// index.ts
// The app's starting file. Loads Expo Router (the app itself), then, on Android builds that
// include the widget library, registers the home-screen widgets so they can draw even when
// the app is closed. (Skipped in Expo Go, where widgets can't run.)

import "expo-router/entry";
import { widgetsAvailable } from "./src/widgets/snapshot";

if (widgetsAvailable()) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { registerWidgetTaskHandler } = require("react-native-android-widget");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { widgetTaskHandler } = require("./src/widgets/widget-task-handler");
  registerWidgetTaskHandler(widgetTaskHandler);
}
