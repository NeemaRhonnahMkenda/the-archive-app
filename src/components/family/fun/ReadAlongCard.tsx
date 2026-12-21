// src/components/family/fun/ReadAlongCard.tsx
// Read-along nights: plan a time, everyone says if they're in and gets a reminder 15 minutes before.
// Afterwards it shows who read that evening and how many pages the family read together.
// Whoever planned one can change it (day, time, length, name, note) or delete it.
// People who said they're going get a notification when it's moved or cancelled.

import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import Sheet from "@/components/book/Sheet";
import Avatar from "@/components/family/Avatar";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { confirmDialog } from "@/lib/dialog";
import type { MemberMeta } from "@/lib/family";
import {
  createReadAlong,
  deleteReadAlong,
  hoursLabel,
  rsvp,
  updateReadAlong,
  type Overview,
  type ReadAlong,
} from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, Chip, FunButton, FunCard, OwnerActions } from "./ui";

type Toast = (type: "success" | "error", message: string) => void;

const whenLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function ReadAlongCard({
  ov,
  userId,
  metaFor,
  showToast,
}: {
  ov: Overview;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  // The sheet plans a new one (null editing) or changes one of yours
  const [plan, setPlan] = useState(false);
  const [editing, setEditing] = useState<ReadAlong | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const openPlan = (r: ReadAlong | null) => {
    setEditing(r);
    setSheetKey((k) => k + 1); // fresh form every time it opens
    setPlan(true);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const now = Date.now();
  const upcoming = ov.readalongs.filter((r) => new Date(r.starts_at).getTime() + r.minutes * 60_000 > now);
  const past = ov.readalongs.filter((r) => new Date(r.starts_at).getTime() + r.minutes * 60_000 <= now).reverse();

  async function answer(r: ReadAlong, going: boolean) {
    setBusy(r.id);
    try {
      await rsvp(r.id, going);
      if (going) showToast("success", "You're in! I'll remind you 15 minutes before.");
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(r: ReadAlong) {
    const upcomingOne = new Date(r.starts_at).getTime() > Date.now();
    const ok = await confirmDialog({
      title: upcomingOne ? "Cancel this read-along?" : "Delete this read-along?",
      message: upcomingOne
        ? `"${r.title}" will be removed and everyone who said they're going will be told.`
        : `"${r.title}" will be removed for everyone.`,
      confirmText: upcomingOne ? "Cancel it" : "Delete",
      cancelText: "Keep it",
      tone: "danger",
      icon: "delete",
    });
    if (!ok) return false;
    try {
      await deleteReadAlong(r.id);
      showToast("success", upcomingOne ? "Read-along cancelled." : "Read-along deleted.");
      return true;
    } catch (e) {
      showToast("error", (e as Error).message);
      return false;
    }
  }

  return (
    <FunCard tone="navy" delay={180}>
      <CardHead
        icon="moon"
        title="Read-along nights"
        sub="Same time, different books, reading together"
        light
        right={<FunButton label="+ Plan" kind="gold" small onPress={() => openPlan(null)} />}
      />

      {upcoming.length === 0 && past.length === 0 && (
        <Text style={styles.emptyText}>
          Pick an evening and everyone reads at the same time. I&apos;ll remind everyone 15 minutes before.
        </Text>
      )}

      {upcoming.map((r) => {
        const mine = r.rsvps[userId];
        const going = Object.entries(r.rsvps).filter(([, g]) => g).map(([u]) => u);
        const live = new Date(r.starts_at).getTime() <= now;
        return (
          <View key={r.id} style={styles.event}>
            <Text style={styles.when}>{live ? "ON NOW" : whenLabel(r.starts_at).toUpperCase()}</Text>
            <Text style={styles.title}>{r.title}</Text>
            {!!r.note && <Text style={styles.note}>{r.note}</Text>}
            <View style={styles.goingRow}>
              {going.map((u, i) => (
                <View key={u} style={{ marginLeft: i ? -8 : 0 }}>
                  <Avatar name={metaFor(u).name} color={tc(metaFor(u).color)} imageUrl={metaFor(u).avatarUrl} size="sm" ring />
                </View>
              ))}
              <Text style={styles.goingText}>
                {going.length} going · {r.minutes} min
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <FunButton label={mine ? "✓ I'm in" : "I'm in"} kind={mine ? "sage" : "outline"} small style={{ flex: 1 }} busy={busy === r.id && mine !== true} onPress={() => answer(r, true)} />
              <FunButton label={mine === false ? "✓ Can't make it" : "Can't make it"} kind={mine === false ? "gold" : "outline"} small style={{ flex: 1 }} onPress={() => answer(r, false)} />
            </View>
            {r.created_by === userId && (
              <OwnerActions
                light
                center
                actions={[
                  ...(live ? [] : [{ label: "Edit", icon: "pencil" as const, onPress: () => openPlan(r) }]),
                  { label: "Cancel it", icon: "trash", danger: true, onPress: () => remove(r) },
                ]}
              />
            )}
          </View>
        );
      })}

      {past.slice(0, 2).map((r) => {
        const joined = Object.entries(r.joined ?? {});
        const pages = joined.reduce((s, [, v]) => s + v.pages, 0);
        const minutes = joined.reduce((s, [, v]) => s + v.minutes, 0);
        return (
          <View key={r.id} style={[styles.event, styles.pastEvent]}>
            <Text style={styles.when}>{whenLabel(r.starts_at).toUpperCase()}</Text>
            <Text style={styles.title}>{r.title}</Text>
            {joined.length ? (
              <>
                <View style={styles.goingRow}>
                  {joined.map(([u], i) => (
                    <View key={u} style={{ marginLeft: i ? -8 : 0 }}>
                      <Avatar name={metaFor(u).name} color={tc(metaFor(u).color)} imageUrl={metaFor(u).avatarUrl} size="sm" ring />
                    </View>
                  ))}
                  <Text style={styles.goingText}>{joined.length} read that evening</Text>
                </View>
                <Text style={styles.together}>
                  {pages ? `${pages.toLocaleString()} pages together` : `${hoursLabel(minutes)} together`}
                </Text>
              </>
            ) : (
              <Text style={styles.note}>Nobody logged reading that day. Next time!</Text>
            )}
            {r.created_by === userId && (
              <OwnerActions light actions={[{ label: "Delete", icon: "trash", danger: true, onPress: () => remove(r) }]} />
            )}
          </View>
        );
      })}

      <PlanSheet
        key={sheetKey}
        open={plan}
        onClose={() => setPlan(false)}
        editing={editing}
        onDelete={async (r) => {
          if (await remove(r)) setPlan(false);
        }}
        showToast={showToast}
      />
    </FunCard>
  );
}

// ------------------------------------------------------------
// Plan one, or change one of yours
// ------------------------------------------------------------

const LENGTHS = [20, 30, 45, 60, 90];

function PlanSheet({
  open,
  onClose,
  editing,
  onDelete,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  editing: ReadAlong | null;
  onDelete: (r: ReadAlong) => void;
  showToast: Toast;
}) {
  // Where the one being edited sits: which day from today, and the time of day
  const startAt = editing ? new Date(editing.starts_at) : null;
  const startDay = (() => {
    if (!startAt) return 0;
    const a = new Date();
    a.setHours(0, 0, 0, 0);
    const b = new Date(startAt);
    b.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86_400_000));
  })();
  const days = useMemo(() => {
    const out: { label: string; date: Date }[] = [];
    for (let i = 0; i < Math.max(14, startDay + 1); i++) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + i);
      out.push({
        label: i === 0 ? "Tonight" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }),
        date: d,
      });
    }
    return out;
  }, [startDay]);
  const [day, setDay] = useState(startDay);
  const [minutesOfDay, setMinutesOfDay] = useState(
    startAt ? startAt.getHours() * 60 + startAt.getMinutes() : 20 * 60, // 8pm
  );
  const [length, setLength] = useState(editing?.minutes ?? 30);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const lengths = LENGTHS.includes(length) ? LENGTHS : [...LENGTHS, length].sort((a, b) => a - b);
  const [saving, setSaving] = useState(false);

  const start = new Date(days[day].date);
  start.setMinutes(minutesOfDay);
  const inPast = start.getTime() < Date.now();
  const timeText = start.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });

  async function save() {
    setSaving(true);
    try {
      const r = {
        title: title.trim() || `${days[day].label === "Tonight" ? "Tonight's" : `${days[day].label}'s`} read-along`,
        startsAt: start,
        minutes: length,
        note,
      };
      if (editing) {
        await updateReadAlong(editing.id, r);
        const moved = start.getTime() !== new Date(editing.starts_at).getTime() || length !== editing.minutes;
        showToast("success", moved ? "Read-along updated. Everyone going has been told." : "Read-along updated.");
      } else {
        await createReadAlong(r);
        showToast("success", "Read-along planned! Everyone gets a reminder.");
      }
      setTitle("");
      setNote("");
      onClose();
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Edit read-along" : "Plan a read-along"}
      subtitle={
        editing ? "Change the day, time or details. Anyone going gets told if it moves." : "Everyone reads their own book at the same time."
      }
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Day</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          contentOffset={{ x: Math.max(0, startDay - 1) * 96, y: 0 }}
        >
          {days.map((d, i) => (
            <Chip key={d.label} label={d.label} active={day === i} onPress={() => setDay(i)} />
          ))}
        </ScrollView>
        <Text style={styles.label}>Time</Text>
        <View style={styles.stepper}>
          <Pressable onPress={() => setMinutesOfDay((m) => Math.max(6 * 60, m - 30))} style={styles.stepBtn} accessibilityLabel="Earlier">
            <Text style={styles.stepText}>−</Text>
          </Pressable>
          <Text style={[styles.stepValue, inPast && { color: tc("#b0563f") }]}>{timeText}</Text>
          <Pressable onPress={() => setMinutesOfDay((m) => Math.min(23 * 60 + 30, m + 30))} style={styles.stepBtn} accessibilityLabel="Later">
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
        {inPast && <Text style={styles.warn}>That time has passed. Pick a later time or another day.</Text>}
        <Text style={styles.label}>How long</Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {lengths.map((m) => (
            <Chip key={m} label={`${m} min`} active={length === m} onPress={() => setLength(m)} />
          ))}
        </View>
        <Text style={styles.label}>Name and note (optional)</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="Sunday night reads" placeholderTextColor={tc(colors.slate400)} maxLength={80} style={styles.input} />
        <TextInput value={note} onChangeText={setNote} placeholder="Bring tea and blankets" placeholderTextColor={tc(colors.slate400)} maxLength={280} style={[styles.input, { marginTop: 8 }]} />
        <FunButton
          label={editing ? "Save changes" : "Plan it"}
          kind="navy"
          onPress={save}
          busy={saving}
          disabled={inPast}
          style={{ marginTop: 16 }}
        />
        {!!editing && (
          <Pressable onPress={() => onDelete(editing)} hitSlop={8} style={styles.sheetDelete} accessibilityRole="button">
            <FamIcon name="trash" size={15} color="#b0563f" strokeWidth={1.8} />
            <Text style={styles.sheetDeleteText}>Cancel this read-along</Text>
          </Pressable>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  emptyText: { marginTop: 12, fontSize: 13.5, lineHeight: 19, color: "rgba(253,250,243,0.75)" },
  event: { marginTop: 14, padding: 14, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.08)" },
  pastEvent: { backgroundColor: "rgba(255,255,255,0.04)" },
  when: { fontSize: 11, letterSpacing: 1.2, fontWeight: "700", color: colors.goldLight },
  title: { marginTop: 3, fontFamily: fonts.serif, fontSize: 18, color: colors.cream },
  note: { marginTop: 3, fontSize: 13, color: "rgba(253,250,243,0.7)" },
  goingRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  goingText: { marginLeft: 8, fontSize: 12.5, color: "rgba(253,250,243,0.75)" },
  together: { marginTop: 8, fontFamily: fonts.serif, fontSize: 17, color: colors.goldLight },
  sheetDelete: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    minHeight: 40,
  },
  sheetDeleteText: { fontSize: 13.5, fontWeight: "600", color: "#b0563f" },
  label: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 11.5,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate500,
    textTransform: "uppercase",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 8,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  stepText: { fontSize: 24, color: colors.navy },
  stepValue: { fontFamily: fonts.serif, fontSize: 28, color: colors.navy },
  warn: { marginTop: 6, fontSize: 12.5, color: "#b0563f" },
  input: {
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.navy,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
}));