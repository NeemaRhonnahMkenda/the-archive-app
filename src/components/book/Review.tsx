// src/components/book/Review.tsx
// Final review in three steps: rating, when you finished, your thoughts. Same rules as the website.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  MONTHS,
  REVIEW_PROMPTS,
  formatFinished,
  formatRating,
  fractionHint,
  ratingLabel,
  reviewErrorMessage,
  saveReview,
  type Review as ReviewRow,
} from "@/lib/book";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import PaperInput from "./PaperInput";
import Sheet from "./Sheet";
import { RatingInput } from "./Stars";

const EARLIEST_YEAR = 1920;
const QUICK_YEARS = 6;

type Props = {
  userId: string;
  bookId: string;
  isDnf: boolean;
  isDone: boolean;
  statusLabel: string;
  review: ReviewRow | null;
  onSaved: (r: ReviewRow) => void;
  notesCount: number;
  onSeeNotes: () => void;
  onMarkFinished: () => void;
  markingFinished: boolean;
  showToast: (type: "success" | "error", message: string) => void;
  onDirtyChange: (dirty: boolean) => void;
};

const initialFrom = (r: ReviewRow | null) => ({
  rating: r?.rating ? Number(r.rating) : 0,
  text: r?.review_text ?? "",
  year: r?.finished_year ? String(r.finished_year) : "",
  month: r?.finished_month ? String(r.finished_month) : "",
});

export default function Review(p: Props) {
  const [initial, setInitial] = useState(() => initialFrom(p.review));
  const [rating, setRating] = useState(initial.rating);
  const [text, setText] = useState(initial.text);
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [yearSheet, setYearSheet] = useState(false);
  const textRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const dirty =
    rating !== initial.rating ||
    text !== initial.text ||
    year !== initial.year ||
    month !== initial.month;
  useEffect(() => p.onDirtyChange(dirty), [dirty, p.onDirtyChange]); // eslint-disable-line react-hooks/exhaustive-deps

  // Left empty, the finish date becomes the month the review was written
  const defaultFinished = useMemo(() => {
    const d = p.review ? new Date(p.review.created_at) : new Date();
    return formatFinished(d.getFullYear(), d.getMonth() + 1);
  }, [p.review]);

  const allYears = useMemo(
    () =>
      Array.from(
        { length: currentYear - EARLIEST_YEAR + 1 },
        (_, i) => currentYear - i,
      ),
    [currentYear],
  );
  const quickYears = useMemo(() => {
    const list = allYears.slice(0, QUICK_YEARS);
    if (year && !list.includes(Number(year))) list.push(Number(year));
    return list;
  }, [allYears, year]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  function chooseYear(y: string) {
    const next = y === year ? "" : y;
    setYear(next);
    if (!next) setMonth("");
    else if (Number(next) === currentYear && Number(month) > currentMonth)
      setMonth("");
  }

  function insertPrompt(prompt: string) {
    setText((cur) => {
      const trimmed = cur.replace(/\s+$/, "");
      return `${trimmed ? `${trimmed}\n\n` : ""}${prompt} `;
    });
    setTimeout(() => textRef.current?.focus(), 120);
  }

  function discard() {
    setRating(initial.rating);
    setText(initial.text);
    setYear(initial.year);
    setMonth(initial.month);
    setError("");
  }

  async function save() {
    if (saving) return;
    setError("");
    if (rating === 0) return setError("Choose a star rating before saving.");
    const y = year ? Number(year) : null;
    const m = y && month ? Number(month) : null;
    if (y && m && (y > currentYear || (y === currentYear && m > currentMonth)))
      return setError(
        "That date is in the future. Choose this month or earlier.",
      );
    if (!dirty) return;

    setSaving(true);
    const { data, error: err } = await saveReview(p.userId, p.bookId, {
      rating,
      review_text: text.trim() || null,
      finished_year: y,
      finished_month: m,
    });
    setSaving(false);

    if (err || !data) {
      console.warn("Review save failed:", err?.message);
      return setError(reviewErrorMessage(err?.code, err?.message));
    }
    const saved = data as ReviewRow;
    const next = initialFrom(saved);
    setInitial(next);
    setRating(next.rating);
    setText(next.text);
    setYear(next.year);
    setMonth(next.month);
    const hadReview = !!p.review;
    p.onSaved(saved);
    p.showToast(
      "success",
      `${hadReview ? "Review updated" : "Review saved"}. Finished ${formatFinished(saved.finished_year, saved.finished_month)}.`,
    );
  }

  return (
    <View style={{ gap: 18 }}>
      {/* Not marked finished yet */}
      {!p.isDone && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            This book is on your{" "}
            <Text style={{ fontWeight: "600" }}>{p.statusLabel}</Text> shelf.
            Reviewing it because you&apos;ve finished?
          </Text>
          <Pressable
            onPress={p.onMarkFinished}
            disabled={p.markingFinished}
            style={({ pressed }) => [
              styles.btnOutline,
              { minHeight: 44 },
              pressed && { opacity: 0.7 },
            ]}
          >
            {p.markingFinished && (
              <ActivityIndicator size="small" color={tc(colors.navy)} />
            )}
            <Text style={styles.btnOutlineText}>Mark as finished</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        {/* 1. Rating */}
        <Step
          n={1}
          title="Your rating"
          hint="Tap, or drag along the stars for quarter and half stars. Tap the same spot again to clear."
          done={rating > 0}
        >
          <RatingInput value={rating} onChange={setRating} />
          <View style={styles.ratingRead}>
            {rating > 0 ? (
              <>
                <Text style={styles.ratingNum}>{formatRating(rating)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ratingLabel}>{ratingLabel(rating)}</Text>
                  {!!fractionHint(rating) && (
                    <Text style={styles.ratingHint}>
                      {Math.floor(rating)} stars {fractionHint(rating)}
                    </Text>
                  )}
                </View>
              </>
            ) : (
              <Text style={styles.ratingHint}>Not rated yet</Text>
            )}
          </View>
        </Step>

        {/* 2. When */}
        <Step
          n={2}
          title={p.isDnf ? "When did you put it down?" : "When did you finish?"}
          hint={
            year
              ? undefined
              : `Leave it empty and we'll use ${defaultFinished}.`
          }
          done={!!year}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            keyboardShouldPersistTaps="handled"
          >
            {quickYears.map((y) => {
              const on = String(y) === year;
              return (
                <Pressable
                  key={y}
                  onPress={() => chooseYear(String(y))}
                  style={[styles.chip, on && styles.chipOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Text
                    style={[styles.chipText, on && styles.chipTextOn]}
                    maxFontSizeMultiplier={1.2}
                  >
                    {y}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setYearSheet(true)}
              style={[styles.chip, styles.chipDashed]}
            >
              <Text style={styles.chipText}>Earlier…</Text>
            </Pressable>
          </ScrollView>

          {!!year && (
            <View style={styles.months}>
              {[0, 1, 2].map((row) => (
                <View key={row} style={styles.monthRow}>
                  {MONTHS.slice(row * 4, row * 4 + 4).map((name, j) => {
                    const m = row * 4 + j + 1;
                    const future =
                      Number(year) === currentYear && m > currentMonth;
                    const on = String(m) === month;
                    return (
                      <Pressable
                        key={name}
                        disabled={future}
                        onPress={() => setMonth(on ? "" : String(m))}
                        style={[
                          styles.month,
                          { flex: 1 },
                          on && styles.chipOn,
                          future && { opacity: 0.35 },
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: future }}
                        accessibilityLabel={name}
                      >
                        <Text
                          style={[styles.chipText, on && styles.chipTextOn]}
                          maxFontSizeMultiplier={1.2}
                        >
                          {name.slice(0, 3)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
          {!!year && (
            <Text style={styles.small}>
              {month
                ? `${p.isDnf ? "Put down" : "Finished"} ${formatFinished(Number(year), Number(month))}.`
                : "Month is optional."}
            </Text>
          )}
        </Step>

        {/* 3. Thoughts */}
        <Step
          n={3}
          title={p.isDnf ? "Why you stopped" : "Your thoughts"}
          hint="A few lines or a few pages. Tap a starter if you're not sure where to begin."
          done={!!text.trim()}
          optional
          last
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            keyboardShouldPersistTaps="handled"
          >
            {REVIEW_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt}
                onPress={() => insertPrompt(prompt)}
                style={styles.prompt}
              >
                <Text style={styles.promptText} maxFontSizeMultiplier={1.2}>
                  + {prompt.replace(/:$/, "")}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ marginTop: 12 }}>
            <PaperInput
              ref={textRef}
              value={text}
              onChangeText={setText}
              minLines={8}
              placeholder={
                p.isDnf
                  ? "What made you put it down? Was there anything you liked?"
                  : "What stayed with you? The characters, the writing, the ending…"
              }
              accessibilityLabel={p.isDnf ? "Why you stopped" : "Your thoughts"}
            />
          </View>
          <View style={styles.underText}>
            <Text style={styles.small}>
              {words ? `${words} words` : "Private to you"}
            </Text>
            {p.notesCount > 0 && (
              <Pressable onPress={p.onSeeNotes} hitSlop={8}>
                <Text style={styles.linkSmall}>
                  Look back at your {p.notesCount}{" "}
                  {p.notesCount === 1 ? "note" : "notes"}
                </Text>
              </Pressable>
            )}
          </View>
        </Step>

        {/* Save */}
        <View style={styles.saveBar}>
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!error && dirty && (
            <Text style={styles.unsaved}>● Unsaved changes</Text>
          )}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {dirty && !!p.review && (
              <Pressable
                onPress={discard}
                style={({ pressed }) => [
                  styles.btnOutline,
                  { flex: 1 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.btnOutlineText}>Discard</Text>
              </Pressable>
            )}
            <Pressable
              onPress={save}
              disabled={saving || !dirty || rating === 0}
              style={({ pressed }) => [
                styles.btnDark,
                { flex: 1 },
                (saving || !dirty || rating === 0) && { opacity: 0.45 },
                pressed && { opacity: 0.8 },
              ]}
            >
              {saving && (
                <ActivityIndicator size="small" color={tc(colors.cream)} />
              )}
              <Text style={styles.btnDarkText}>
                {saving
                  ? "Saving…"
                  : p.review
                    ? "Update review"
                    : "Save review"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <Text style={styles.private}>Only you can see this review.</Text>

      <Sheet
        open={yearSheet}
        title={p.isDnf ? "Year you put it down" : "Year you finished"}
        onClose={() => setYearSheet(false)}
      >
        <FlatList
          data={allYears}
          keyExtractor={(y) => String(y)}
          numColumns={4}
          style={{ maxHeight: 360 }}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
          renderItem={({ item }) => {
            const on = String(item) === year;
            return (
              <Pressable
                onPress={() => {
                  chooseYear(String(item));
                  setYearSheet(false);
                }}
                style={[styles.month, { flex: 1 }, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {item}
                </Text>
              </Pressable>
            );
          }}
        />
      </Sheet>
    </View>
  );
}

function Step({
  n,
  title,
  hint,
  done,
  optional,
  last,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  done: boolean;
  optional?: boolean;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.step, !last && styles.stepRule]}>
      <View style={styles.stepHead}>
        <View style={[styles.stepNum, done && styles.stepNumDone]}>
          <Text style={[styles.stepNumText, done && { color: tc("#fff") }]}>
            {done ? "✓" : n}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <Text style={styles.stepTitle}>{title}</Text>
            {optional && <Text style={styles.small}>Optional</Text>}
          </View>
          {!!hint && <Text style={styles.stepHint}>{hint}</Text>}
        </View>
      </View>
      <View style={{ marginTop: 16 }}>{children}</View>
    </View>
  );
}

const styles = themedStyles(() => ({
  banner: {
    borderRadius: 18,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.2)",
    padding: 14,
    gap: 12,
  },
  bannerText: { fontSize: 14, lineHeight: 21, color: "#6c5c85" },
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    shadowColor: colors.navy,
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 2,
  },
  step: { paddingHorizontal: 18, paddingVertical: 20 },
  stepRule: { borderBottomWidth: 1, borderBottomColor: "rgba(15,23,42,0.06)" },
  stepHead: { flexDirection: "row", gap: 12 },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumDone: { backgroundColor: colors.sage },
  stepNumText: { fontSize: 12, fontWeight: "700", color: colors.slate500 },
  stepTitle: {
    flexShrink: 1,
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 27,
    color: colors.navy,
  },
  stepHint: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: colors.slate500,
  },

  ratingRead: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 40,
    borderRadius: 14,
    backgroundColor: "rgba(198,154,61,0.08)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  ratingNum: {
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: 32,
    color: colors.navy,
  },
  ratingLabel: { fontSize: 14, fontWeight: "600", color: colors.navy },
  ratingHint: { fontSize: 12, color: colors.slate500 },

  chips: { gap: 8, paddingRight: 4 },
  chip: {
    minHeight: 38,
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  chipDashed: { borderStyle: "dashed", backgroundColor: "transparent" },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 14, color: colors.slate600 },
  chipTextOn: { color: colors.cream, fontWeight: "600" },
  months: { marginTop: 12, gap: 8 },
  monthRow: { flexDirection: "row", gap: 8 },
  month: {
    minHeight: 40,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },

  prompt: {
    minHeight: 36,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(154,134,185,0.45)",
    backgroundColor: "rgba(247,245,250,0.8)",
    justifyContent: "center",
  },
  promptText: { fontSize: 13, color: "#6c5c85" },
  underText: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  small: { fontSize: 12, color: colors.slate400, marginTop: 8 },
  linkSmall: {
    fontSize: 12,
    color: colors.sageDark,
    textDecorationLine: "underline",
    marginTop: 8,
  },

  saveBar: {
    padding: 16,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    backgroundColor: colors.cardSoft,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  unsaved: { fontSize: 12, color: colors.gold, textAlign: "center" },
  error: { fontSize: 13, color: "#a14e43", textAlign: "center" },
  btnDark: {
    minHeight: 50,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 25,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnOutline: {
    minHeight: 50,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnOutlineText: { color: colors.navy, fontSize: 14, fontWeight: "600" },
  private: { fontSize: 12, color: colors.slate400, textAlign: "center" },
}));