// src/widgets/widget-task-handler.tsx
// Android calls this when an Archive widget is added, resized, due for its regular
// refresh (every 30 minutes) or tapped. It draws the widget from the numbers the app
// saved on the phone, so it works even when the app is closed.
// Taps open the app at the right page (each widget uses an "OPEN_URI" link), so there's
// nothing else to handle here.

import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { renderArchiveWidget } from "./ReadingWidgets";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  switch (widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED":
      renderWidget(renderArchiveWidget(widgetInfo.widgetName, widgetInfo));
      break;
    default:
      // WIDGET_DELETED: nothing stored per widget. WIDGET_CLICK: links open the app.
      break;
  }
}