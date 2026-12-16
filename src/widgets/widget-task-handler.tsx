// src/widgets/widget-task-handler.tsx
// Android calls this when an Archive widget is added, resized, due for its regular
// refresh (every 30 minutes) or tapped. It draws the widget from the numbers the app
// saved on the phone, so it works even when the app is closed.
//
// Taps that change the widget in place (no app opening):
//   - NEXT_TIP  tap Archie or his speech bubble for the next reading tip
//   - TAB       switch the wide widget between Streak and Goal
// Every other tap opens the app at the right page (an "OPEN_URI" link).
// What happened is recorded for the "Home screen widgets" card on the Profile page.

import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { renderArchiveWidget } from "./ReadingWidgets";
import { readWidgetUi, writeWidgetStatus, writeWidgetUi } from "./snapshot";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget, clickAction, clickActionData } = props;

  if (widgetAction === "WIDGET_CLICK") {
    if (clickAction === "NEXT_TIP") {
      const ui = readWidgetUi();
      writeWidgetUi({ tip: ui.tip + 1, tipAt: Date.now() });
    } else if (clickAction === "TAB") {
      const tab = clickActionData?.tab === "goal" ? "goal" : "streak";
      writeWidgetUi({ tab });
    } else {
      return; // links open the app by themselves
    }
  } else if (widgetAction !== "WIDGET_ADDED" && widgetAction !== "WIDGET_UPDATE" && widgetAction !== "WIDGET_RESIZED") {
    return;
  }

  try {
    renderWidget(renderArchiveWidget(widgetInfo.widgetName, widgetInfo));
    writeWidgetStatus({ drawnAt: new Date().toISOString(), error: null });
  } catch (e) {
    writeWidgetStatus({ error: `${widgetInfo.widgetName}: ${(e as Error).message}` });
    throw e;
  }
}