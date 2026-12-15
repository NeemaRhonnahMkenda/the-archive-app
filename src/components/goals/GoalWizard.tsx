// src/components/goals/GoalWizard.tsx
// Set up or change a year's reading goal in four short steps:
//   1. Books      – how many, with what that means per month and per day
//   2. Daily time – minutes a day and days a week, and whether that's enough
//   3. Extras     – pages, slump alerts, challenges and a motto (all optional)
//   4. Review     – everything on one screen, then save
// Every number explains itself using your own reading speed.

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
    CHALLENGE_PRESETS,
    HEAVY_MINUTES,
    KIND_HINT,
    booksForMinutes,
    describeEvery,
    formatDuration,
    minutesForBooks,
    readingSpeed,
    roundNice,
    roundTo5,
    saveGoalDraft,
    yearTiming,
    type ChallengeKind,
    type GoalDraft,
    type YearGoal,
    type YearProgress,
} from "@/lib/goals";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    Switch,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const STEPS = ["Books", "Daily time", "Extras", "Review"];
const BOOK_CHIPS = [6, 12, 24, 36, 52, 100];
const MINUTE_CHIPS = [10, 15, 20, 30, 45, 60, 90, 120];
const SLUMP_CHIPS = [5, 7, 10, 14, 21];
// Same limits as the database (yearly_goals.slump_days)
const SLUMP_MIN = 3;
const SLUMP_MAX = 60;

export default function GoalWizard({
  open,
  onClose,
  userId,
  existing,
  initial,
  progress,
  booksDoneThisYear,
  startStep = 0,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  existing: YearGoal | null;
  initial: GoalDraft;
  /** Reading data used for your speed (this year's) */
  progress: YearProgress | null;
  /** Books already finished in the goal's year (0 for next year) */
  booksDoneThisYear: number;
  startStep?: number;
  onSaved: (year: number) => void;
}) {
  const [draft, setDraft] = useState<GoalDraft>(initial);
  const [step, setStep] = useState(startStep);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(initial);
      setStep(startStep);
      setError("");
    }
  }, [open, initial, startStep]);

  const set = (patch: Partial<GoalDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const speed = useMemo(() => readingSpeed(progress), [progress]);
  const t = yearTiming(draft.year);
  const days = t.phase === "future" ? t.total : t.remaining;
  const isCurrent = t.phase === "current";

  const hasAim = !!(draft.books_target || draft.pages_target || draft.daily_minutes);

  async function save() {
    if (!hasAim) {
      setError("Choose at least one: books, pages or daily time.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveGoalDraft(userId, draft, existing);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSaved(draft.year);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const next = () => {
    Haptics.selectionAsync().catch(() => {});
    if (step < STEPS.length - 1) setStep(step + 1);
    else save();
  };

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={styles.screen} edges={["top", "bottom", "left", "right"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {/* Header */}
          <View style={styles.header}>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={styles.close}>Cancel</Text>
            </Pressable>
            <Text style={styles.headerTitle}>
              {existing ? "Edit" : "Set"} your {draft.year} goal
            </Text>
            <View style={{ width: 52 }} />
          </View>

          {/* Steps */}
          <View style={styles.steps} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
            {STEPS.map((s, i) => (
              <Pressable
                key={s}
                onPress={() => setStep(i)}
                style={styles.stepItem}
                accessibilityRole="button"
                accessibilityState={{ selected: i === step }}
              >
                <View style={[styles.stepBar, i <= step && styles.stepBarOn]} />
                <Text style={[styles.stepText, i === step && styles.stepTextOn]}>{s}</Text>
              </Pressable>
            ))}
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {step === 0 && (
              <BooksStep draft={draft} set={set} speed={speed} days={days} done={booksDoneThisYear} isCurrent={isCurrent} />
            )}
            {step === 1 && <TimeStep draft={draft} set={set} speed={speed} days={days} done={booksDoneThisYear} />}
            {step === 2 && <ExtrasStep draft={draft} set={set} speed={speed} />}
            {step === 3 && <ReviewStep draft={draft} speed={speed} days={days} done={booksDoneThisYear} goStep={setStep} />}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            {!!error && <Text style={styles.error}>{error}</Text>}
            {!hasAim && step < 3 && step > 0 && (
              <Text style={styles.warn}>Turn on books, pages or daily time to have something to aim for.</Text>
            )}
            <View style={{ flexDirection: "row", gap: 10 }}>
              {step > 0 && (
                <Pressable onPress={() => setStep(step - 1)} style={({ pressed }) => [styles.btnGhost, pressed && { opacity: 0.7 }]}>
                  <Text style={styles.btnGhostText}>Back</Text>
                </Pressable>
              )}
              <Pressable
                onPress={next}
                disabled={saving || (step === 3 && !hasAim)}
                style={({ pressed }) => [styles.btnDark, { flex: 1 }, (pressed || saving) && { opacity: 0.85 }, step === 3 && !hasAim && { opacity: 0.5 }]}
                accessibilityRole="button"
              >
                {saving && <ActivityIndicator size="small" color={tc(colors.cream)} />}
                <Text style={styles.btnDarkText}>{step < 3 ? "Next" : saving ? "Saving…" : existing ? "Save changes" : "Start my goal"}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ============================================================
// Step 1: books
// ============================================================

type StepProps = {
  draft: GoalDraft;
  set: (p: Partial<GoalDraft>) => void;
  speed: ReturnType<typeof readingSpeed>;
};

function BooksStep({ draft, set, speed, days, done, isCurrent }: StepProps & { days: number; done: number; isCurrent: boolean }) {
  const on = draft.books_target != null;
  const target = draft.books_target ?? 12;
  const left = Math.max(target - done, 0);
  const minutes = minutesForBooks(left, days, 7, speed);
  const heavy = minutes > HEAVY_MINUTES;
  const comfortable = Math.max(done + 1, Math.floor(booksForMinutes(60, days, 7, speed)) + done);
  const [calc, setCalc] = useState(false);
  const [calcMinutes, setCalcMinutes] = useState(20);
  const calcBooks = Math.max(1, Math.round(booksForMinutes(calcMinutes, days, 7, speed)) + done);

  return (
    <View>
      <Text style={styles.q}>How many books would you like to read in {draft.year}?</Text>
      <ToggleRow label="Count books" value={on} onChange={(v) => set({ books_target: v ? target : null })} />

      {on && (
        <>
          <BigStepper value={target} unit={target === 1 ? "book" : "books"} step={1} min={1} max={1000} onChange={(v) => set({ books_target: v })} />
          <Chips values={BOOK_CHIPS} selected={target} format={(v) => String(v)} onPick={(v) => set({ books_target: v })} />

          <Insight>
            {isCurrent && done > 0 && (
              <Line strong>
                {done} {done === 1 ? "book" : "books"} you&apos;ve finished since 1 January already count.
              </Line>
            )}
            {left === 0 ? (
              <Line>You&apos;ve already reached this. Try a bigger number?</Line>
            ) : (
              <>
                <Line>
                  That&apos;s {roundNice(left / Math.max(days / 30.44, 0.5))} books a month, or {describeEvery(left, days)}.
                </Line>
                <Line>
                  At your pace, about <Text style={styles.em}>{formatDuration(minutes)} of reading a day</Text>.
                </Line>
              </>
            )}
            <SpeedNote speed={speed} />
          </Insight>

          {heavy && (
            <Advice
              text={`That's more than ${HEAVY_MINUTES / 60} hours a day, which is hard to keep up. ${comfortable} books needs about an hour a day.`}
              action={`Use ${comfortable} books`}
              onPress={() => set({ books_target: comfortable })}
            />
          )}

          <Pressable onPress={() => setCalc((c) => !c)} style={styles.linkRow} accessibilityRole="button">
            <Text style={styles.link}>{calc ? "Hide" : "Not sure? Work it out from your free time"}</Text>
          </Pressable>
          {calc && (
            <View style={styles.subCard}>
              <Text style={styles.label}>If I read every day for…</Text>
              <Chips values={MINUTE_CHIPS} selected={calcMinutes} format={(v) => `${v} min`} onPick={setCalcMinutes} />
              <Text style={[styles.body2, { marginTop: 10 }]}>
                …I could finish about <Text style={styles.em}>{calcBooks} books</Text> in {draft.year}.
              </Text>
              <Pressable
                onPress={() => set({ books_target: calcBooks, daily_minutes: calcMinutes, days_per_week: 7 })}
                style={({ pressed }) => [styles.btnOutline, { marginTop: 12, alignSelf: "flex-start" }, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.btnOutlineText}>
                  Use {calcBooks} books and {calcMinutes} min a day
                </Text>
              </Pressable>
            </View>
          )}
        </>
      )}

      {!on && (
        <Insight>
          <Line>No problem. You can aim for daily reading time or pages instead in the next steps.</Line>
        </Insight>
      )}
    </View>
  );
}

// ============================================================
// Step 2: daily time
// ============================================================

function TimeStep({ draft, set, speed, days, done }: StepProps & { days: number; done: number }) {
  const on = draft.daily_minutes != null;
  const minutes = draft.daily_minutes ?? 20;
  const dpw = draft.days_per_week;
  const weekly = minutes * dpw;
  const books = Math.floor(booksForMinutes(minutes, days, dpw, speed)) + done;
  const target = draft.books_target;
  const needed = target ? minutesForBooks(Math.max(target - done, 0), days, dpw, speed) : null;
  const enough = target ? books >= target : null;

  return (
    <View>
      <Text style={styles.q}>How much time would you like to read each day?</Text>
      <ToggleRow label="Set a daily reading time" value={on} onChange={(v) => set({ daily_minutes: v ? minutes : null })} />

      {on && (
        <>
          <BigStepper value={minutes} unit="min a day" step={5} min={5} max={720} onChange={(v) => set({ daily_minutes: v })} />
          <Chips values={MINUTE_CHIPS} selected={minutes} format={(v) => (v >= 60 ? formatDuration(v) : `${v} min`)} onPick={(v) => set({ daily_minutes: v })} />

          <Text style={[styles.label, { marginTop: 22 }]}>How many days a week?</Text>
          <View style={styles.dayRow}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <Pressable
                key={n}
                onPress={() => set({ days_per_week: n })}
                style={[styles.dayChip, dpw === n && styles.chipOn]}
                accessibilityRole="radio"
                accessibilityState={{ selected: dpw === n }}
                accessibilityLabel={`${n} days a week`}
              >
                <Text style={[styles.chipText, dpw === n && styles.chipTextOn]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>{dpw === 7 ? "Every day" : dpw === 5 ? "Most days, with weekends free" : `${dpw} days a week, any days you like`}</Text>

          <Insight>
            <Line>
              That&apos;s <Text style={styles.em}>{formatDuration(weekly)} a week</Text>, which adds up to about{" "}
              <Text style={styles.em}>{books} books</Text> in {draft.year}.
            </Line>
            <SpeedNote speed={speed} />
          </Insight>

          {target && enough === false && needed != null && (
            <Advice
              text={`Not quite enough for your ${target} books. You'd need about ${formatDuration(needed)} on each reading day.`}
              action={needed <= HEAVY_MINUTES ? `Use ${formatDuration(roundTo5(needed))}` : undefined}
              onPress={() => set({ daily_minutes: roundTo5(needed) })}
            />
          )}
          {target && enough && (
            <View style={styles.okRow}>
              <Text style={styles.okIcon}>✓</Text>
              <Text style={styles.okText}>Enough to reach your {target} books.</Text>
            </View>
          )}
        </>
      )}

      {!on && (
        <Insight>
          <Line>Without a daily time, the app tracks your books and pages only. You can add it any time.</Line>
        </Insight>
      )}
    </View>
  );
}

// ============================================================
// Step 3: extras
// ============================================================

function ExtrasStep({ draft, set, speed }: StepProps) {
  const pagesOn = draft.pages_target != null;
  const suggestedPages = Math.round(((draft.books_target ?? 12) * speed.bookPages) / 500) * 500 || 5000;
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(5);
  const used = new Set(draft.challenges.map((c) => c.kind));

  const addChallenge = (kind: ChallengeKind, t: string, n: number) => {
    if (draft.challenges.length >= 12) return;
    set({ challenges: [...draft.challenges, { kind, title: t, target: n }] });
    Haptics.selectionAsync().catch(() => {});
  };
  const updateChallenge = (i: number, patch: Partial<GoalDraft["challenges"][number]>) =>
    set({ challenges: draft.challenges.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const removeChallenge = (i: number) => set({ challenges: draft.challenges.filter((_, j) => j !== i) });

  return (
    <View>
      <Text style={styles.q}>Make it yours</Text>
      <Text style={styles.body2}>All optional. Skip anything you don&apos;t need.</Text>

      {/* Pages */}
      <Section title="Pages" hint="Count every page of the books you finish">
        <ToggleRow label="Set a page goal" value={pagesOn} onChange={(v) => set({ pages_target: v ? suggestedPages : null })} />
        {pagesOn && (
          <BigStepper
            value={draft.pages_target ?? suggestedPages}
            unit="pages"
            step={500}
            min={100}
            max={1000000}
            onChange={(v) => set({ pages_target: v })}
          />
        )}
      </Section>

      {/* Slumps */}
      <Section title="Slump alert" hint="Get a nudge and a catch-up plan when you stop reading for a while">
        <Text style={styles.label}>Tell me after this many days without reading</Text>
        <Chips values={SLUMP_CHIPS} selected={draft.slump_days} format={(v) => `${v} days`} onPick={(v) => set({ slump_days: v })} />

        {/* Any number of days you like */}
        <View style={[styles.customRow, !SLUMP_CHIPS.includes(draft.slump_days) && styles.customRowOn]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.customLabel}>Custom</Text>
            <Text style={styles.hint}>
              Any number from {SLUMP_MIN} to {SLUMP_MAX} days
            </Text>
          </View>
          <MiniStepper
            value={draft.slump_days}
            min={SLUMP_MIN}
            max={SLUMP_MAX}
            editable
            unit="days"
            onChange={(v) => set({ slump_days: v })}
          />
        </View>
        <Text style={styles.hint}>
          {draft.slump_days <= 5
            ? "A quick nudge: good for building a daily habit."
            : draft.slump_days <= 14
              ? "A balanced alert: busy weeks won't set it off."
              : "A relaxed alert: only long breaks count as a slump."}
        </Text>
      </Section>

      {/* Challenges */}
      <Section title="Challenges" hint="Counted automatically from the books you finish">
        <View style={styles.chips}>
          {CHALLENGE_PRESETS.filter((p) => !used.has(p.kind)).map((p) => (
            <Pressable
              key={p.kind}
              onPress={() => addChallenge(p.kind, p.title, p.target)}
              style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel={`Add ${p.title}: ${p.hint}`}
            >
              <Text style={styles.chipText}>+ {p.title}</Text>
            </Pressable>
          ))}
        </View>

        {draft.challenges.map((c, i) => (
          <View key={`${c.kind}-${i}`} style={styles.challengeRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.challengeTitle} numberOfLines={2}>{c.title}</Text>
              <Text style={styles.hint}>{KIND_HINT[c.kind]}</Text>
            </View>
            <MiniStepper value={c.target} onChange={(v) => updateChallenge(i, { target: v })} />
            <Pressable onPress={() => removeChallenge(i)} hitSlop={8} accessibilityLabel={`Remove ${c.title}`}>
              <Text style={styles.remove}>×</Text>
            </Pressable>
          </View>
        ))}

        <View style={styles.subCard}>
          <Text style={styles.label}>Your own challenge</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Read 4 classics, finish a series"
            placeholderTextColor={tc(colors.slate400)}
            maxLength={80}
            style={styles.input}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 }}>
            <MiniStepper value={target} onChange={setTarget} />
            <Pressable
              onPress={() => {
                if (!title.trim()) return;
                addChallenge("manual", title.trim(), target);
                setTitle("");
                setTarget(5);
              }}
              disabled={!title.trim()}
              style={({ pressed }) => [styles.btnOutline, { flex: 1 }, (!title.trim() || pressed) && { opacity: 0.5 }]}
            >
              <Text style={styles.btnOutlineText}>Add challenge</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>You tick these off yourself on the Goals page.</Text>
        </View>
      </Section>

      {/* Motto */}
      <Section title="Your why" hint="A line to keep you going (shows on your goal)">
        <TextInput
          value={draft.note}
          onChangeText={(v) => set({ note: v })}
          placeholder="e.g. Less scrolling, more stories"
          placeholderTextColor={tc(colors.slate400)}
          maxLength={280}
          style={styles.input}
        />
      </Section>
    </View>
  );
}

// ============================================================
// Step 4: review
// ============================================================

function ReviewStep({
  draft,
  speed,
  days,
  done,
  goStep,
}: {
  draft: GoalDraft;
  speed: ReturnType<typeof readingSpeed>;
  days: number;
  done: number;
  goStep: (n: number) => void;
}) {
  const left = draft.books_target ? Math.max(draft.books_target - done, 0) : 0;
  const rows: { label: string; value: string; step: number }[] = [];
  if (draft.books_target) rows.push({ label: "Books", value: `${draft.books_target} books`, step: 0 });
  if (draft.daily_minutes)
    rows.push({
      label: "Daily time",
      value: `${formatDuration(draft.daily_minutes)}, ${draft.days_per_week === 7 ? "every day" : `${draft.days_per_week} days a week`}`,
      step: 1,
    });
  if (draft.pages_target) rows.push({ label: "Pages", value: `${draft.pages_target.toLocaleString()} pages`, step: 2 });
  rows.push({ label: "Slump alert", value: `After ${draft.slump_days} days`, step: 2 });
  if (draft.challenges.length) rows.push({ label: "Challenges", value: draft.challenges.map((c) => `${c.title} (${c.target})`).join(", "), step: 2 });
  if (draft.note.trim()) rows.push({ label: "Your why", value: `“${draft.note.trim()}”`, step: 2 });

  return (
    <View>
      <Text style={styles.q}>Your {draft.year} goal</Text>
      <View style={[styles.subCard, { paddingVertical: 4 }]}>
        {rows.map((r, i) => (
          <Pressable key={r.label} onPress={() => goStep(r.step)} style={[styles.reviewRow, i > 0 && styles.rule]} accessibilityHint="Opens this step to change it">
            <Text style={styles.reviewLabel}>{r.label}</Text>
            <Text style={styles.reviewValue}>{r.value}</Text>
            <Text style={styles.edit}>Edit</Text>
          </Pressable>
        ))}
      </View>

      {!!draft.books_target && left > 0 && (
        <Insight>
          <Line strong>Your plan</Line>
          <Line>• {roundNice(left / Math.max(days / 30.44, 0.5))} books a month ({describeEvery(left, days)})</Line>
          <Line>• About {formatDuration(minutesForBooks(left, days, draft.days_per_week, speed))} on each reading day</Line>
          <Line>• Around {Math.ceil((left * speed.bookPages) / Math.max(1, (days * draft.days_per_week) / 7))} pages a reading day</Line>
          <SpeedNote speed={speed} />
        </Insight>
      )}
      <Text style={[styles.hint, { marginTop: 12 }]}>You can change any of this later.</Text>
    </View>
  );
}

// ============================================================
// Small pieces
// ============================================================

function SpeedNote({ speed }: { speed: ReturnType<typeof readingSpeed> }) {
  return (
    <Text style={styles.speed}>
      {speed.fromMySessions ? `You read about ${speed.pagesPerHour} pages an hour` : `Using a typical ${speed.pagesPerHour} pages an hour (log sessions with pages in the Diary to use yours)`}
      {`, and ${speed.fromMyBooks ? "your" : "a typical"} book is about ${speed.bookPages} pages (≈ ${roundNice(speed.hoursPerBook)} h).`}
    </Text>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.hint}>{hint}</Text>
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: bg(colors.sage), false: bg("rgba(15,23,42,0.15)") }}
        thumbColor={Platform.OS === "android" ? bg(colors.field) : undefined}
        accessibilityLabel={label}
      />
    </View>
  );
}

function BigStepper({
  value,
  unit,
  step,
  min,
  max,
  onChange,
}: {
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const bump = (d: number) => {
    Haptics.selectionAsync().catch(() => {});
    onChange(clamp(value + d));
  };
  return (
    <View style={styles.bigStepper}>
      <RoundButton label="−" onPress={() => bump(-step)} disabled={value <= min} a11y={`Less, ${step}`} />
      <View style={{ alignItems: "center", flex: 1 }}>
        <TextInput
          value={text}
          onChangeText={(v) => setText(v.replace(/[^0-9]/g, ""))}
          onEndEditing={() => {
            const n = Number(text);
            if (text && Number.isFinite(n)) onChange(clamp(n));
            else setText(String(value));
          }}
          onSubmitEditing={() => {
            const n = Number(text);
            if (text && Number.isFinite(n)) onChange(clamp(n));
          }}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={7}
          style={styles.bigNumber}
          accessibilityLabel={unit}
          selectTextOnFocus
        />
        <Text style={styles.bigUnit}>{unit}</Text>
      </View>
      <RoundButton label="+" onPress={() => bump(step)} disabled={value >= max} a11y={`More, ${step}`} />
    </View>
  );
}

function MiniStepper({
  value,
  onChange,
  min = 1,
  max = 1000,
  editable = false,
  unit,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  /** Let people type the number as well as tap − and + */
  editable?: boolean;
  unit?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const commit = () => {
    const n = Number(text);
    if (text && Number.isFinite(n)) onChange(clamp(n));
    else setText(String(value));
  };
  const bump = (d: number) => {
    Haptics.selectionAsync().catch(() => {});
    onChange(clamp(value + d));
  };
  return (
    <View style={styles.mini}>
      <Pressable
        onPress={() => bump(-1)}
        disabled={value <= min}
        hitSlop={6}
        style={[styles.miniBtn, value <= min && { opacity: 0.35 }]}
        accessibilityLabel="Less"
      >
        <Text style={styles.miniBtnText}>−</Text>
      </Pressable>
      {editable ? (
        <TextInput
          value={text}
          onChangeText={(v) => setText(v.replace(/[^0-9]/g, ""))}
          onEndEditing={commit}
          onSubmitEditing={commit}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={String(max).length}
          selectTextOnFocus
          style={[styles.miniValue, styles.miniInput]}
          accessibilityLabel={unit ? `Number of ${unit}` : "Number"}
        />
      ) : (
        <Text style={styles.miniValue}>{value}</Text>
      )}
      <Pressable
        onPress={() => bump(1)}
        disabled={value >= max}
        hitSlop={6}
        style={[styles.miniBtn, value >= max && { opacity: 0.35 }]}
        accessibilityLabel="More"
      >
        <Text style={styles.miniBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

function RoundButton({ label, onPress, disabled, a11y }: { label: string; onPress: () => void; disabled?: boolean; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.round, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Text style={styles.roundText}>{label}</Text>
    </Pressable>
  );
}

function Chips({ values, selected, format, onPick }: { values: number[]; selected: number; format: (v: number) => string; onPick: (v: number) => void }) {
  return (
    <View style={styles.chips}>
      {values.map((v) => (
        <Pressable
          key={v}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onPick(v);
          }}
          style={[styles.chip, selected === v && styles.chipOn]}
          accessibilityRole="radio"
          accessibilityState={{ selected: selected === v }}
        >
          <Text style={[styles.chipText, selected === v && styles.chipTextOn]}>{format(v)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Insight({ children }: { children: ReactNode }) {
  return <View style={styles.insight}>{children}</View>;
}

function Line({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <Text style={[styles.insightText, strong && { fontWeight: "700" }]}>{children}</Text>;
}

function Advice({ text, action, onPress }: { text: string; action?: string; onPress: () => void }) {
  return (
    <View style={styles.advice}>
      <Text style={styles.adviceText}>{text}</Text>
      {action && (
        <Pressable onPress={onPress} style={({ pressed }) => [styles.adviceBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={styles.adviceBtnText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ============================================================
// Styles
// ============================================================

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 10 },
  close: { fontSize: 15, color: colors.slate500, width: 52 },
  headerTitle: { fontFamily: fonts.serif, fontSize: 18, color: colors.navy, textAlign: "center", flex: 1 },
  steps: { flexDirection: "row", gap: 6, paddingHorizontal: 18, marginTop: 4 },
  stepItem: { flex: 1, gap: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: "rgba(15,23,42,0.08)" },
  stepBarOn: { backgroundColor: colors.sage },
  stepText: { fontSize: 11.5, color: colors.slate400 },
  stepTextOn: { color: colors.navy, fontWeight: "700" },
  body: { padding: 20, paddingBottom: 40, maxWidth: 640, width: "100%", alignSelf: "center" },
  q: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 33, color: colors.navy },
  body2: { marginTop: 6, fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  label: { fontSize: 13.5, fontWeight: "600", color: colors.slate600, marginBottom: 8 },
  hint: { marginTop: 4, fontSize: 12.5, lineHeight: 18, color: colors.slate500 },
  em: { fontWeight: "700", color: colors.navy },
  toggleRow: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  toggleLabel: { fontSize: 15, fontWeight: "600", color: colors.navy },
  bigStepper: { marginTop: 18, flexDirection: "row", alignItems: "center", gap: 12 },
  bigNumber: {
    fontFamily: fonts.serif,
    fontSize: 54,
    lineHeight: 64,
    color: colors.navy,
    textAlign: "center",
    minWidth: 120,
    padding: 0,
    includeFontPadding: false,
  },
  bigUnit: { fontSize: 14, color: colors.slate500, marginTop: -2 },
  round: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  roundText: { fontSize: 26, lineHeight: 30, color: colors.navy },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.slate600 },
  chipTextOn: { color: colors.cream },
  dayRow: { flexDirection: "row", gap: 6 },
  dayChip: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  insight: { marginTop: 18, borderRadius: 18, padding: 16, gap: 6, backgroundColor: colors.sageSoft },
  insightText: { fontSize: 14.5, lineHeight: 21, color: colors.sageDark },
  speed: { marginTop: 4, fontSize: 12, lineHeight: 17, color: colors.slate500 },
  advice: { marginTop: 12, borderRadius: 18, padding: 16, backgroundColor: "#fbf3e2", borderWidth: 1, borderColor: "rgba(198,154,61,0.35)", gap: 10 },
  adviceText: { fontSize: 14, lineHeight: 20, color: "#7a5a17" },
  adviceBtn: { alignSelf: "flex-start", minHeight: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: colors.navy, justifyContent: "center" },
  adviceBtnText: { color: colors.cream, fontSize: 13.5, fontWeight: "600" },
  okRow: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  okIcon: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.sage, color: "#fff", textAlign: "center", lineHeight: 24, fontWeight: "700", overflow: "hidden" },
  okText: { fontSize: 14, color: colors.sageDark, fontWeight: "600" },
  linkRow: { marginTop: 16, alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
  link: { fontSize: 14, color: colors.sageDark, textDecorationLine: "underline" },
  subCard: { marginTop: 12, borderRadius: 18, padding: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)" },
  section: { marginTop: 26 },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  challengeRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  challengeTitle: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  remove: { fontSize: 22, color: colors.slate400, paddingHorizontal: 4 },
  mini: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 16, backgroundColor: "rgba(15,23,42,0.05)", padding: 3 },
  miniBtn: { width: 32, height: 32, borderRadius: 14, backgroundColor: colors.field, alignItems: "center", justifyContent: "center" },
  miniBtnText: { fontSize: 18, color: colors.navy },
  miniValue: { minWidth: 30, textAlign: "center", fontSize: 15, fontWeight: "700", color: colors.navy },
  miniInput: { minWidth: 40, height: 32, padding: 0, includeFontPadding: false },
  customRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  customRowOn: { borderColor: colors.navy, borderWidth: 1.5 },
  customLabel: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    fontSize: 15.5,
    color: colors.navy,
  },
  reviewRow: { paddingVertical: 14, gap: 2 },
  rule: { borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)" },
  reviewLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color: colors.slate400 },
  reviewValue: { fontSize: 15.5, lineHeight: 22, color: colors.navy, paddingRight: 40 },
  edit: { position: "absolute", right: 0, top: 14, fontSize: 13, color: colors.sageDark, textDecorationLine: "underline" },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 8, borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)", backgroundColor: colors.cream },
  error: { fontSize: 13.5, color: "#a14e43" },
  warn: { fontSize: 13, color: "#8a6a22" },
  btnDark: { minHeight: 52, borderRadius: 26, backgroundColor: colors.navy, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  btnDarkText: { color: colors.cream, fontSize: 15.5, fontWeight: "600" },
  btnGhost: { minHeight: 52, paddingHorizontal: 22, borderRadius: 26, borderWidth: 1, borderColor: "rgba(15,23,42,0.12)", justifyContent: "center" },
  btnGhostText: { fontSize: 15, color: colors.slate600, fontWeight: "600" },
  btnOutline: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.sage, alignItems: "center", justifyContent: "center" },
  btnOutlineText: { fontSize: 14, fontWeight: "600", color: colors.sageDark },
}));