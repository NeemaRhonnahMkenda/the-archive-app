// src/components/profile/RemindersCard.tsx
// Reading reminders on the Profile page: turn them on, choose which ones and when,
// and see what's coming up. Never more than one a day (see lib/reminders.ts).

import Sheet from "@/components/book/Sheet";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import {
    WEEKDAYS,
    WEEKDAY_SHORT,
    askPermission,
    describeDays,
    formatTime,
    formatWhen,
    loadReminderSettings,
    onReminderSettings,
    permissionState,
    rescheduleReminders,
    saveReminderSettings,
    sendTestReminder,
    supported,
    upcomingReminders,
    type PermissionState,
    type ReminderSettings,
} from "@/lib/reminders";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, Switch, Text, View } from "react-native";

const TIMES = [
  { h: 7, m: 0 },
  { h: 12, m: 30 },
  { h: 18, m: 0 },
  { h: 20, m: 30 },
  { h: 21, m: 30 },
];

export default function RemindersCard({ userId }: { userId: string | null }) {
  const [s, setS] = useState<ReminderSettings>(loadReminderSettings);
  const [perm, setPerm] = useState<PermissionState>("undetermined");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<"daily" | "weekly" | null>(null);
  const [iosTime, setIosTime] = useState(false);
  const [upcoming, setUpcoming] = useState<{ id: string; title: string; at: Date | null }[]>([]);

  useEffect(() => onReminderSettings(setS), []);

  const refresh = useCallback(async () => {
    if (!supported) return;
    setPerm(await permissionState());
    await rescheduleReminders(userId);
    setUpcoming((await upcomingReminders()).slice(0, 4));
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const update = (patch: Partial<ReminderSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveReminderSettings(next);
    setTimeout(() => upcomingReminders().then((u) => setUpcoming(u.slice(0, 4))), 2500);
  };

  async function turnOn() {
    setBusy(true);
    const ok = await askPermission();
    setPerm(await permissionState());
    if (ok) {
      update({ enabled: true });
      await rescheduleReminders(userId);
      setUpcoming((await upcomingReminders()).slice(0, 4));
    }
    setBusy(false);
  }

  function turnOff() {
    showAlert("Turn off all reminders?", "You can turn them back on any time.", [
      { text: "Keep them", style: "cancel" },
      { text: "Turn off", style: "destructive", onPress: () => update({ enabled: false }) },
    ]);
  }

  const pickTime = () => {
    const value = new Date();
    value.setHours(s.daily.hour, s.daily.minute, 0, 0);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "time",
        // Only called when a time is chosen (cancelling calls onDismiss instead)
        onValueChange: (_e, d) => update({ daily: { ...s.daily, hour: d.getHours(), minute: d.getMinutes() } }),
      });
    } else setIosTime(true);
  };

  if (!supported) return null;

  // ---------- Off ----------
  if (!s.enabled || perm !== "granted") {
    const blocked = perm === "denied";
    return (
      <View style={styles.card}>
        <Text style={styles.h2} accessibilityRole="header">
          Reminders
        </Text>
        <Text style={styles.sub}>
          A gentle nudge to read, a weekly check-in on your goal, and a heads-up if you hit a slump. Never more than one a day.
        </Text>
        {blocked ? (
          <>
            <Text style={styles.warn}>Notifications are turned off for The Archive in your phone&apos;s settings.</Text>
            <Pressable onPress={() => Linking.openSettings()} style={({ pressed }) => [styles.btnOutline, pressed && { opacity: 0.7 }]}>
              <Text style={styles.btnOutlineText}>Open phone settings</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={turnOn} disabled={busy} style={({ pressed }) => [styles.btnDark, (pressed || busy) && { opacity: 0.85 }]} accessibilityRole="button">
            {busy && <ActivityIndicator size="small" color={tc(colors.cream)} />}
            <Text style={styles.btnDarkText}>Turn on reminders</Text>
          </Pressable>
        )}
      </View>
    );
  }

  // ---------- On ----------
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h2} accessibilityRole="header">
            Reminders
          </Text>
          <Text style={styles.sub}>Never more than one a day. Tap a reminder to change it.</Text>
        </View>
        <View style={styles.onPill}>
          <Text style={styles.onPillText}>On</Text>
        </View>
      </View>

      {/* Daily */}
      <Row
        title="Daily reading"
        detail={`${formatTime(s.daily.hour, s.daily.minute)} · ${describeDays(s.daily.days)} · skipped once you've read`}
        value={s.daily.on}
        onToggle={(on) => update({ daily: { ...s.daily, on } })}
        onPress={() => setOpen(open === "daily" ? null : "daily")}
        expanded={open === "daily"}
      />
      {open === "daily" && s.daily.on && (
        <View style={styles.panel}>
          <Text style={styles.label}>Time</Text>
          <View style={styles.chips}>
            {TIMES.map((t) => {
              const on = s.daily.hour === t.h && s.daily.minute === t.m;
              return (
                <Pressable key={`${t.h}:${t.m}`} onPress={() => update({ daily: { ...s.daily, hour: t.h, minute: t.m } })} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{formatTime(t.h, t.m)}</Text>
                </Pressable>
              );
            })}
            {Platform.OS !== "web" && (
              <Pressable onPress={pickTime} style={styles.chip}>
                <Text style={styles.chipText}>Other time…</Text>
              </Pressable>
            )}
          </View>
          <Text style={[styles.label, { marginTop: 14 }]}>Days</Text>
          <View style={styles.days}>
            {WEEKDAY_SHORT.map((d, i) => {
              const on = s.daily.days.includes(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    const days = on ? s.daily.days.filter((x) => x !== i) : [...s.daily.days, i];
                    if (days.length) update({ daily: { ...s.daily, days } });
                  }}
                  style={[styles.day, on && styles.chipOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={WEEKDAYS[i]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{d}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.chips, { marginTop: 8 }]}>
            {[
              { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
              { label: "Weekdays", days: [1, 2, 3, 4, 5] },
              { label: "Weekends", days: [0, 6] },
            ].map((o) => (
              <Pressable key={o.label} onPress={() => update({ daily: { ...s.daily, days: o.days } })} style={styles.linkChip}>
                <Text style={styles.link}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Weekly */}
      <Row
        title="Weekly check-in"
        detail={`${WEEKDAYS[s.weekly.weekday]}s at ${formatTime(s.weekly.hour, 0)} · how your week and goal are going`}
        value={s.weekly.on}
        onToggle={(on) => update({ weekly: { ...s.weekly, on } })}
        onPress={() => setOpen(open === "weekly" ? null : "weekly")}
        expanded={open === "weekly"}
      />
      {open === "weekly" && s.weekly.on && (
        <View style={styles.panel}>
          <Text style={styles.label}>Day</Text>
          <View style={styles.days}>
            {WEEKDAY_SHORT.map((d, i) => {
              const on = s.weekly.weekday === i;
              return (
                <Pressable key={i} onPress={() => update({ weekly: { ...s.weekly, weekday: i } })} style={[styles.day, on && styles.chipOn]} accessibilityLabel={WEEKDAYS[i]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{d}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.label, { marginTop: 14 }]}>Time</Text>
          <View style={styles.chips}>
            {[9, 12, 18, 20].map((h) => (
              <Pressable key={h} onPress={() => update({ weekly: { ...s.weekly, hour: h } })} style={[styles.chip, s.weekly.hour === h && styles.chipOn]}>
                <Text style={[styles.chipText, s.weekly.hour === h && styles.chipTextOn]}>{formatTime(h, 0)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <Row
        title="Slump nudge"
        detail="Once, when you go as many days without reading as your goal's slump alert"
        value={s.slump.on}
        onToggle={(on) => update({ slump: { on } })}
      />
      <Row title="Monthly recap" detail="The 1st of each month, in the morning" value={s.monthly.on} onToggle={(on) => update({ monthly: { on } })} />
      <Row title="New year" detail="20 December to plan next year, and 1 January when your goal starts" value={s.newYear.on} onToggle={(on) => update({ newYear: { on } })} />

      {/* Coming up */}
      <View style={styles.upcoming}>
        <Text style={styles.upTitle}>Coming up</Text>
        {upcoming.length === 0 ? (
          <Text style={styles.upEmpty}>Nothing booked for the next two weeks.</Text>
        ) : (
          upcoming.map((u) => (
            <View key={u.id} style={styles.upRow}>
              <View style={styles.upDot} />
              <Text style={styles.upWhen}>{u.at ? formatWhen(u.at) : ""}</Text>
              <Text style={styles.upText} numberOfLines={1}>
                {u.title}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.footer}>
        <Pressable
          onPress={() =>
            sendTestReminder().catch(() =>
              showAlert("The test didn't send", "Check that notifications are allowed for The Archive in your phone's settings.")
            )
          }
          hitSlop={8}
        >
          <Text style={styles.link}>Send a test</Text>
        </Pressable>
        <Pressable onPress={turnOff} hitSlop={8}>
          <Text style={[styles.link, { color: tc("#a14e43") }]}>Turn off all</Text>
        </Pressable>
      </View>

      {/* iPhone time picker */}
      {Platform.OS === "ios" && (
        <Sheet open={iosTime} title="Reminder time" onClose={() => setIosTime(false)}>
          <DateTimePicker
            mode="time"
            display="spinner"
            value={(() => {
              const d = new Date();
              d.setHours(s.daily.hour, s.daily.minute, 0, 0);
              return d;
            })()}
            onValueChange={(_e, d) => update({ daily: { ...s.daily, hour: d.getHours(), minute: d.getMinutes() } })}
          />
          <Pressable onPress={() => setIosTime(false)} style={styles.btnDark}>
            <Text style={styles.btnDarkText}>Done</Text>
          </Pressable>
        </Sheet>
      )}
    </View>
  );
}

function Row({
  title,
  detail,
  value,
  onToggle,
  onPress,
  expanded,
}: {
  title: string;
  detail: string;
  value: boolean;
  onToggle: (v: boolean) => void;
  onPress?: () => void;
  expanded?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        onPress={value ? onPress : undefined}
        disabled={!onPress || !value}
        style={{ flex: 1, minWidth: 0 }}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityHint={onPress ? "Change when it's sent" : undefined}
      >
        <Text style={styles.rowTitle}>
          {title}
          {onPress && value ? <Text style={styles.chev}>{expanded ? "  ▴" : "  ▾"}</Text> : null}
        </Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </Pressable>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ true: bg(colors.sage), false: bg("rgba(15,23,42,0.15)") }}
        thumbColor={Platform.OS === "android" ? bg(colors.field) : undefined}
        accessibilityLabel={title}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 26, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)", padding: 20 },
  h2: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, color: colors.navy },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate500 },
  warn: { marginTop: 12, fontSize: 13.5, lineHeight: 19, color: "#8a6a22" },
  onPill: { marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.sageSoft },
  onPillText: { fontSize: 12, fontWeight: "700", color: colors.sageDark },
  row: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)", flexDirection: "row", alignItems: "center", gap: 12 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.navy },
  chev: { fontSize: 12, color: colors.slate400 },
  rowDetail: { marginTop: 2, fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  panel: { marginTop: 10, padding: 14, borderRadius: 16, backgroundColor: colors.cardSoft, borderWidth: 1, borderColor: "rgba(15,23,42,0.05)" },
  label: { fontSize: 12.5, fontWeight: "600", color: colors.slate600, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, borderColor: "rgba(15,23,42,0.12)", backgroundColor: colors.field, justifyContent: "center" },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13.5, fontWeight: "600", color: colors.slate600 },
  chipTextOn: { color: colors.cream },
  days: { flexDirection: "row", gap: 6 },
  day: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, borderColor: "rgba(15,23,42,0.12)", backgroundColor: colors.field, alignItems: "center", justifyContent: "center" },
  linkChip: { minHeight: 30, justifyContent: "center", marginRight: 6 },
  link: { fontSize: 13.5, color: colors.sageDark, textDecorationLine: "underline" },
  upcoming: { marginTop: 18, padding: 14, borderRadius: 16, backgroundColor: colors.lilacSoft },
  upTitle: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: colors.slate500, marginBottom: 6 },
  upEmpty: { fontSize: 13, color: colors.slate500 },
  upRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  upDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lilac },
  upWhen: { fontSize: 13, fontWeight: "600", color: colors.navy, minWidth: 120 },
  upText: { flex: 1, fontSize: 13, color: colors.slate600 },
  footer: { marginTop: 14, flexDirection: "row", justifyContent: "space-between" },
  btnDark: { marginTop: 16, minHeight: 50, borderRadius: 25, backgroundColor: colors.navy, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnOutline: { marginTop: 12, minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.sage, alignItems: "center", justifyContent: "center" },
  btnOutlineText: { fontSize: 14.5, fontWeight: "600", color: colors.sageDark },
}));