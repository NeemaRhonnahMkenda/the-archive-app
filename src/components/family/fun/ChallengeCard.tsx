// src/components/family/fun/ChallengeCard.tsx
// Family reading challenges ("200 books in 2027", "50 hours this month"):
// a ring split into everyone's share, plus a sheet to set one up.
// Whoever set a challenge up can edit it (name, what counts, target, dates) or delete it.

import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import Sheet from "@/components/book/Sheet";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { confirmDialog } from "@/lib/dialog";
import { addDays, localDateString } from "@/lib/diary";
import type { MemberMeta } from "@/lib/family";
import {
  challengeTotal,
  createChallenge,
  deleteChallenge,
  updateChallenge,
  type Challenge,
  type Overview,
} from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, Chip, FunButton, FunCard, OwnerActions } from "./ui";

const UNIT: Record<Challenge["kind"], [string, string]> = {
  books: ["book", "books"],
  hours: ["hour", "hours"],
  pages: ["page", "pages"],
};
const unit = (kind: Challenge["kind"], n: number) => UNIT[kind][n === 1 ? 0 : 1];
const fmt = (kind: Challenge["kind"], n: number) =>
  kind === "hours" ? String(Math.round(n * 10) / 10) : Math.round(n).toLocaleString();

function StackedRing({ c, metaFor, size = 132 }: { c: Challenge; metaFor: (id: string) => MemberMeta; size?: number }) {
  const stroke = 14;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const total = challengeTotal(c);
  let offset = 0;
  const segments = Object.entries(c.shares)
    .filter(([, v]) => Number(v) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([uid, v]) => {
      const frac = Math.min(Number(v) / c.target, Math.max(0, 1 - offset));
      const seg = { uid, start: offset, frac };
      offset += frac;
      return seg;
    })
    .filter((s) => s.frac > 0);
  const done = total >= c.target;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={tc("rgba(15,23,42,0.08)")} strokeWidth={stroke} fill="none" />
        {segments.map((s) => (
          <Circle
            key={s.uid}
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={tc(metaFor(s.uid).color)}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${Math.max(circ * s.frac - 2, 0.1)} ${circ}`}
            transform={`rotate(${-90 + s.start * 360} ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      {done ? <FamIcon name="check" size={34} color={colors.sageDark} strokeWidth={2} /> : <Text style={styles.ringBig}>{fmt(c.kind, total)}</Text>}
      <Text style={styles.ringSmall}>
        {done ? "Done!" : `of ${c.target.toLocaleString()} ${unit(c.kind, c.target)}`}
      </Text>
    </View>
  );
}

export default function ChallengeCard({
  ov,
  userId,
  metaFor,
  showToast,
}: {
  ov: Overview;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  showToast: (type: "success" | "error", message: string) => void;
}) {
  // The sheet is for a new challenge (null editing) or for changing one of yours
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState<Challenge | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const openSheet = (c: Challenge | null) => {
    setEditing(c);
    setSheetKey((k) => k + 1); // fresh form every time it opens
    setSheet(true);
  };
  const active = ov.challenges.filter((c) => c.ends_on >= ov.today);
  const recent = ov.challenges.filter((c) => c.ends_on < ov.today);

  async function remove(c: Challenge) {
    const ok = await confirmDialog({
      title: "Delete this challenge?",
      message: `"${c.title}" will be gone for everyone in the family. This can't be undone.`,
      confirmText: "Delete",
      cancelText: "Keep it",
      tone: "danger",
      icon: "delete",
    });
    if (!ok) return false;
    try {
      await deleteChallenge(c.id);
      showToast("success", "Challenge deleted.");
      return true;
    } catch (e) {
      showToast("error", (e as Error).message);
      return false;
    }
  }

  return (
    <FunCard tone="sage" delay={140}>
      <CardHead
        icon="target"
        title="Family challenge"
        sub="One goal, everyone chipping in"
        right={<FunButton label="+ New" kind="outline" small onPress={() => openSheet(null)} />}
      />
      {active.length === 0 && recent.length === 0 ? (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Text style={styles.empty}>
            Set a goal together, like 200 books next year or 50 hours this month. Everyone&apos;s reading counts towards it.
          </Text>
          <FunButton label="Set a family challenge" onPress={() => openSheet(null)} />
        </View>
      ) : (
        [...active, ...recent].map((c) => {
          const total = challengeTotal(c);
          const ends = new Date(`${c.ends_on}T00:00:00`);
          const daysLeft = Math.round((ends.getTime() - new Date(`${ov.today}T00:00:00`).getTime()) / 86_400_000);
          return (
            <View key={c.id} style={styles.challenge}>
              <StackedRing c={c} metaFor={metaFor} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.cTitle}>{c.title}</Text>
                <Text style={styles.cWhen}>
                  {c.starts_on > ov.today
                    ? `Starts ${new Date(`${c.starts_on}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                    : daysLeft < 0
                      ? `Ended · ${total >= c.target ? "completed!" : `${fmt(c.kind, total)} ${unit(c.kind, total)}`}`
                      : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left · ${fmt(c.kind, Math.max(0, c.target - total))} to go`}
                </Text>
                <View style={{ marginTop: 8, gap: 4 }}>
                  {Object.entries(c.shares)
                    .sort((a, b) => Number(b[1]) - Number(a[1]))
                    .map(([uid, v]) => (
                      <View key={uid} style={styles.legend}>
                        <View style={[styles.dot, { backgroundColor: tc(metaFor(uid).color) }]} />
                        <Text style={styles.legendName} numberOfLines={1}>
                          {metaFor(uid).label}
                        </Text>
                        <Text style={styles.legendValue}>{fmt(c.kind, Number(v))}</Text>
                      </View>
                    ))}
                </View>
                {c.created_by === userId && (
                  <OwnerActions
                    actions={[
                      ...(daysLeft >= 0 ? [{ label: "Edit", icon: "pencil" as const, onPress: () => openSheet(c) }] : []),
                      { label: "Delete", icon: "trash", danger: true, onPress: () => remove(c) },
                    ]}
                  />
                )}
              </View>
            </View>
          );
        })
      )}
      <ChallengeSheet
        key={sheetKey}
        open={sheet}
        onClose={() => setSheet(false)}
        today={ov.today}
        editing={editing}
        onDelete={async (c) => {
          if (await remove(c)) setSheet(false);
        }}
        showToast={showToast}
      />
    </FunCard>
  );
}

// ------------------------------------------------------------
// New challenge, or change one of yours
// ------------------------------------------------------------

// "keep" = the dates the challenge already has (only when editing)
type Period = "keep" | "week" | "month" | "year" | "next_year";

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function periodDates(p: Period, today: string): [string, string, string] {
  const d = new Date(`${today}T00:00:00`);
  const y = d.getFullYear();
  if (p === "week") {
    const dow = (d.getDay() + 6) % 7;
    const start = addDays(today, -dow);
    return [start, addDays(start, 6), "this week"];
  }
  if (p === "month") {
    const start = localDateString(new Date(y, d.getMonth(), 1));
    const end = localDateString(new Date(y, d.getMonth() + 1, 0));
    return [start, end, d.toLocaleDateString("en-GB", { month: "long" })];
  }
  if (p === "year") return [`${y}-01-01`, `${y}-12-31`, String(y)];
  return [`${y + 1}-01-01`, `${y + 1}-12-31`, String(y + 1)];
}

function ChallengeSheet({
  open,
  onClose,
  today,
  editing,
  onDelete,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  editing: Challenge | null;
  onDelete: (c: Challenge) => void;
  showToast: (type: "success" | "error", message: string) => void;
}) {
  const december = today.slice(5, 7) === "12";
  const [kind, setKind] = useState<Challenge["kind"]>(editing?.kind ?? "books");
  const [period, setPeriod] = useState<Period>(editing ? "keep" : december ? "next_year" : "year");
  const [target, setTarget] = useState(editing?.target ?? (december ? 200 : 100));
  const [title, setTitle] = useState(editing?.title ?? "");
  const [saving, setSaving] = useState(false);

  const [starts, ends, when] =
    period === "keep" && editing
      ? [editing.starts_on, editing.ends_on, `${shortDate(editing.starts_on)} to ${shortDate(editing.ends_on)}`]
      : periodDates(period === "keep" ? "year" : period, today);
  const suggested =
    period === "keep"
      ? `${target.toLocaleString()} ${unit(kind, target)}`
      : `${target.toLocaleString()} ${unit(kind, target)} ${period === "year" || period === "next_year" ? "in " : ""}${when}`;
  const steps = useMemo(() => (kind === "pages" ? 100 : kind === "hours" ? 5 : 5), [kind]);

  async function save() {
    setSaving(true);
    try {
      const c = { title: title.trim() || suggested, kind, target, starts, ends };
      if (editing) {
        await updateChallenge(editing.id, c);
        showToast("success", "Challenge updated.");
      } else {
        await createChallenge(c);
        showToast("success", "Challenge set! Everyone's reading counts.");
      }
      setTitle("");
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
      title={editing ? "Edit challenge" : "New family challenge"}
      subtitle={editing ? "Change the goal, what counts or the dates." : "Pick what to count and for how long."}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Count</Text>
        <View style={styles.chips}>
          {(["books", "hours", "pages"] as const).map((k) => (
            <Chip
              key={k}
              label={k === "books" ? "Books finished" : k === "hours" ? "Hours read" : "Pages read"}
              active={kind === k}
              onPress={() => {
                setKind(k);
                if (k === kind) return;
                setTarget(k === "books" ? (period.includes("year") ? 100 : 10) : k === "hours" ? 50 : 2000);
              }}
            />
          ))}
        </View>
        <Text style={styles.label}>When</Text>
        <View style={styles.chips}>
          {(
            [
              ...(editing ? ([["keep", "Keep dates"]] as const) : []),
              ["week", "This week"],
              ["month", "This month"],
              ["year", "This year"],
              ["next_year", "Next year"],
            ] as const
          ).map(([p, l]) => (
            <Chip key={p} label={l} active={period === p} onPress={() => setPeriod(p)} />
          ))}
        </View>
        {!!editing && (
          <Text style={styles.dates}>
            {shortDate(starts)} to {shortDate(ends)}
          </Text>
        )}
        <Text style={styles.label}>Target</Text>
        <View style={styles.stepper}>
          <Pressable onPress={() => setTarget((t) => Math.max(1, t - steps))} style={styles.stepBtn} accessibilityLabel="Less">
            <Text style={styles.stepText}>−</Text>
          </Pressable>
          <View style={{ alignItems: "center", flex: 1 }}>
            <Text style={styles.stepValue}>{target.toLocaleString()}</Text>
            <Text style={styles.stepUnit}>{unit(kind, target)}</Text>
          </View>
          <Pressable onPress={() => setTarget((t) => Math.min(100000, t + steps))} style={styles.stepBtn} accessibilityLabel="More">
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
        <Text style={styles.label}>Name (optional)</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={suggested}
          placeholderTextColor={tc(colors.slate400)}
          maxLength={80}
          style={styles.input}
        />
        <FunButton
          label={editing ? "Save changes" : "Start the challenge"}
          onPress={save}
          busy={saving}
          style={{ marginTop: 16 }}
        />
        {!!editing && (
          <Pressable onPress={() => onDelete(editing)} hitSlop={8} style={styles.sheetDelete} accessibilityRole="button">
            <FamIcon name="trash" size={15} color="#b0563f" strokeWidth={1.8} />
            <Text style={styles.sheetDeleteText}>Delete this challenge</Text>
          </Pressable>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  empty: { fontSize: 13.5, lineHeight: 19, color: colors.slate600 },
  challenge: {
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
    marginTop: 14,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.card,
  },
  ringBig: { fontFamily: fonts.serif, fontSize: 26, color: colors.navy },
  ringSmall: { fontSize: 11.5, color: colors.slate500, textAlign: "center", maxWidth: 90 },
  cTitle: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 22, color: colors.navy },
  cWhen: { marginTop: 2, fontSize: 12.5, color: colors.slate500 },
  legend: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendName: { flex: 1, fontSize: 12.5, color: colors.slate600 },
  legendValue: { fontSize: 12.5, fontWeight: "700", color: colors.navy },
  dates: { marginTop: 8, fontSize: 12.5, color: colors.slate500 },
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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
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
  stepValue: { fontFamily: fonts.serif, fontSize: 30, color: colors.navy },
  stepUnit: { fontSize: 12.5, color: colors.slate500 },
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