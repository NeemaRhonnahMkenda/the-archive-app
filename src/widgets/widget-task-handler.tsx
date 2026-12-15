// src/widgets/widget-task-handler.tsx
// Android calls this when an Archive widget is added, resized, due for its regular
// refresh (every 30 minutes) or tapped. It draws the widget from the numbers the app
// saved on the phone, so it works even when the app is closed.
// Taps open the app at the right page (each widget uses an "OPEN_URI" link).
// What happened is recorded for the "Home screen widgets" card on the Profile page.

import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { renderArchiveWidget } from "./ReadingWidgets";
import { writeWidgetStatus } from "./snapshot";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  if (widgetAction !== "WIDGET_ADDED" && widgetAction !== "WIDGET_UPDATE" && widgetAction !== "WIDGET_RESIZED") return;
  try {
    renderWidget(renderArchiveWidget(widgetInfo.widgetName, widgetInfo));
    writeWidgetStatus({ drawnAt: new Date().toISOString(), error: null });
  } catch (e) {
    writeWidgetStatus({ error: `${widgetInfo.widgetName}: ${(e as Error).message}` });
    throw e;
  }
}