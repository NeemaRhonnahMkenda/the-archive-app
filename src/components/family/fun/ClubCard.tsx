// src/components/family/fun/ClubCard.tsx
// Family book club: one book everyone reads. Shared progress bar (who's on which page/chapter),
// spoiler-safe notes that unlock once you pass their page, and a group rating at the end.
// Whoever started the club can change the book (if it was the wrong pick) or delete the club.

import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import Sheet from "@/components/book/Sheet";
import Avatar from "@/components/family/Avatar";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { confirmDialog } from "@/lib/dialog";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import {
  addClubNote,
  changeClubBook,
  deleteClub,
  finishClub,
  loadClubNotes,
  saveClubProgress,
  stars,
  startClub,
  type Club,
  type ClubNote,
  type Overview,
} from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, Chip, FunButton, FunCard, MiniCover, OwnerActions } from "./ui";

type Toast = (type: "success" | "error", message: string) => void;

export default function ClubCard({
  ov,
  userId,
  metaFor,
  books,
  showToast,
}: {
  ov: Overview;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  books: FamilyBook[];
  showToast: Toast;
}) {
  const active = ov.clubs.find((c) => c.status === "active") ?? null;
  const finished = ov.clubs.filter((c) => c.status === "finished").slice(0, 2);
  const [picker, setPicker] = useState(false);
  const [changing, setChanging] = useState(false); // picker is swapping the book, not starting a club
  const [progress, setProgress] = useState(false);
  const [notes, setNotes] = useState(false);

  const me = active?.progress.find((p) => p.user_id === userId) ?? null;
  const total = active?.total_pages ?? null;
  const ratings = active?.progress.filter((p) => p.rating != null) ?? [];
  const groupRating = ratings.length
    ? Math.round(
        (ratings.reduce((s, p) => s + Number(p.rating), 0) / ratings.length) *
          4,
      ) / 4
    : null;
  const allDone =
    !!active &&
    !!total &&
    active.progress.filter((p) => p.joined).every((p) => p.page >= total);

  async function remove(club: Club) {
    const running = club.status === "active";
    const ok = await confirmDialog({
      title: running ? "Delete this book club?" : "Delete this past club?",
      message: running
        ? `"${club.title}" will be removed with everyone's pages and notes. Anyone who joined will be told. This can't be undone.`
        : `"${club.title}" and its notes will be removed for everyone. This can't be undone.`,
      confirmText: "Delete",
      cancelText: "Keep it",
      tone: "danger",
      icon: "delete",
    });
    if (!ok) return;
    try {
      await deleteClub(club.id);
      showToast("success", "Book club deleted.");
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  async function finish() {
    if (!active) return;
    const ok = await confirmDialog({
      title: "Close the book club?",
      message: groupRating
        ? `Group rating: ${stars(groupRating)} (${groupRating}). It'll move to past clubs.`
        : "It'll move to past clubs.",
      confirmText: "Finish club",
    });
    if (!ok) return;
    try {
      await finishClub(active.id);
      showToast("success", "Book club finished!");
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  return (
    <FunCard tone="lilac" delay={160}>
      <CardHead
        icon="books"
        title="Family book club"
        sub={
          active ? "One book, read together" : "Pick one book everyone reads"
        }
      />

      {!active ? (
        <View style={styles.empty}>
          <Archie mood="happy" size={64} still />
          <Text style={styles.emptyText}>
            Choose a book from the family shelves. Everyone tracks their page,
            leaves spoiler-safe notes, and rates it at the end.
          </Text>
          <FunButton
            label="Start a book club"
            kind="navy"
            onPress={() => {
              setChanging(false);
              setPicker(true);
            }}
          />
        </View>
      ) : (
        <Animated.View entering={FadeIn}>
          <View style={styles.bookRow}>
            <MiniCover
              book={{
                id: active.book_id,
                title: active.title,
                author: active.author,
                cover_url: active.cover_url,
              }}
              width={64}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.bookTitle} numberOfLines={2}>
                {active.title}
              </Text>
              {!!active.author && (
                <Text style={styles.bookAuthor}>{active.author}</Text>
              )}
              <Text style={styles.small}>
                Picked by {metaFor(active.started_by).label} ·{" "}
                {total ? `${total} pages` : "pages unknown"}
              </Text>
            </View>
          </View>

          {/* Shared progress bar with everyone's avatar on it */}
          {total ? (
            <View style={styles.track} accessibilityLabel="Everyone's progress">
              <View style={styles.trackLine} />
              {active.progress
                .filter((p) => p.joined || p.page > 0)
                .map((p, i) => {
                  const frac = Math.max(0, Math.min(1, p.page / total));
                  return (
                    <View
                      key={p.user_id}
                      style={[
                        styles.marker,
                        { left: `${frac * 100}%`, top: i % 2 ? 22 : 0 },
                      ]}
                    >
                      <Avatar
                        name={metaFor(p.user_id).name}
                        color={tc(metaFor(p.user_id).color)}
                        imageUrl={metaFor(p.user_id).avatarUrl}
                        size="sm"
                        ring
                      />
                    </View>
                  );
                })}
              <Text style={[styles.trackEnd, { left: 0 }]}>Start</Text>
              <View style={[styles.trackEndRow, { right: 0 }]}>
                <Text style={styles.trackEndText}>The end</Text>
                <FamIcon name="flag" size={12} color={colors.slate400} />
              </View>
            </View>
          ) : null}

          <View style={{ marginTop: 6, gap: 6 }}>
            {active.progress.map((p) => (
              <View key={p.user_id} style={styles.personRow}>
                <Avatar
                  name={metaFor(p.user_id).name}
                  color={tc(metaFor(p.user_id).color)}
                  imageUrl={metaFor(p.user_id).avatarUrl}
                  size="sm"
                />
                <Text style={styles.personName} numberOfLines={1}>
                  {metaFor(p.user_id).label}
                </Text>
                <Text style={styles.personPage}>
                  {total && p.page >= total
                    ? `Finished${p.rating ? ` ${stars(p.rating)}` : ""}`
                    : p.page
                      ? `p. ${p.page}${p.chapter ? ` · ${p.chapter}` : ""}`
                      : p.joined
                        ? "Not started"
                        : "Hasn't joined"}
                </Text>
              </View>
            ))}
          </View>

          {groupRating && (
            <View style={styles.group}>
              <Text style={styles.groupText}>
                Group rating so far:{" "}
                <Text style={{ color: tc(colors.gold) }}>
                  {stars(groupRating)}
                </Text>{" "}
                {groupRating}
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            <FunButton
              label={me?.joined ? "Update my page" : "Join in"}
              kind="navy"
              style={{ flex: 1 }}
              onPress={() => setProgress(true)}
            />
            <FunButton
              label={`Notes${active.notes ? ` (${active.notes})` : ""}`}
              kind="outline"
              style={{ flex: 1 }}
              onPress={() => setNotes(true)}
            />
          </View>
          {active.started_by === userId && (
            <FunButton
              label={
                allDone ? "Everyone's done: finish the club" : "Finish the club"
              }
              kind={allDone ? "gold" : "ghost"}
              small
              style={{ marginTop: 10 }}
              onPress={finish}
            />
          )}
          {active.started_by === userId && (
            <OwnerActions
              center
              actions={[
                {
                  label: "Change book",
                  icon: "swap",
                  onPress: () => {
                    setChanging(true);
                    setPicker(true);
                  },
                },
                { label: "Delete club", icon: "trash", danger: true, onPress: () => remove(active) },
              ]}
            />
          )}
        </Animated.View>
      )}

      {finished.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.pastLabel}>PAST CLUBS</Text>
          {finished.map((c) => {
            const rs = c.progress.filter((p) => p.rating != null);
            const avg = rs.length
              ? Math.round(
                  (rs.reduce((s, p) => s + Number(p.rating), 0) / rs.length) *
                    4,
                ) / 4
              : null;
            return (
              <View key={c.id} style={styles.pastRow}>
                <FamIcon name="trophy" size={14} color={colors.gold} />
                <Text style={styles.past} numberOfLines={1}>
                  {c.title}
                  {avg ? `  ${stars(avg)}` : ""}
                </Text>
                {c.started_by === userId && (
                  <Pressable
                    onPress={() => remove(c)}
                    hitSlop={10}
                    style={({ pressed }) => [styles.pastDelete, pressed && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete past club ${c.title}`}
                  >
                    <FamIcon name="trash" size={15} color={colors.slate400} strokeWidth={1.7} />
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      <StartClubSheet
        open={picker}
        onClose={() => setPicker(false)}
        changeFor={changing ? active : null}
        books={books}
        metaFor={metaFor}
        showToast={showToast}
      />
      {active && (
        <ProgressSheet
          open={progress}
          onClose={() => setProgress(false)}
          club={active}
          page={me?.page ?? 0}
          chapter={me?.chapter ?? ""}
          rating={me?.rating ?? null}
          showToast={showToast}
        />
      )}
      {active && (
        <NotesSheet
          open={notes}
          onClose={() => setNotes(false)}
          club={active}
          myPage={me?.page ?? 0}
          userId={userId}
          metaFor={metaFor}
          showToast={showToast}
        />
      )}
    </FunCard>
  );
}

// ------------------------------------------------------------
// Pick the book
// ------------------------------------------------------------

function StartClubSheet({
  open,
  onClose,
  changeFor,
  books,
  metaFor,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  changeFor: Club | null; // set: swap this club's book instead of starting a new club
  books: FamilyBook[];
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const seen = new Set<string>();
    return books
      .filter(
        (b) =>
          !t ||
          b.title.toLowerCase().includes(t) ||
          (b.author ?? "").toLowerCase().includes(t),
      )
      .sort(
        (a, b) =>
          Number(b.status === "want_to_read") -
          Number(a.status === "want_to_read"),
      )
      .filter((b) => {
        const k = b.title.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 40);
  }, [books, q]);

  async function pick(b: FamilyBook) {
    if (changeFor) {
      if (b.id === changeFor.book_id) return onClose();
      // Pages, ratings and notes were about the old book, so they start again
      const started = changeFor.progress.some((p) => p.page > 0 || p.rating != null) || changeFor.notes > 0;
      if (started) {
        const ok = await confirmDialog({
          title: `Switch to "${b.title}"?`,
          message: "Everyone's page, rating and notes for the current book will be cleared. Anyone who joined will be told.",
          confirmText: "Switch book",
          cancelText: "Keep current",
        });
        if (!ok) return;
      }
    }
    setBusy(b.id);
    try {
      if (changeFor) {
        await changeClubBook(changeFor.id, b.id);
        showToast("success", `Club book changed to "${b.title}"`);
      } else {
        await startClub(b.id);
        showToast("success", `Book club started: "${b.title}"`);
      }
      onClose();
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={changeFor ? "Change the club book" : "Pick the club book"}
      subtitle={
        changeFor
          ? `Now reading "${changeFor.title}". Pick the book you meant instead.`
          : "Any book on a family shelf. Want-to-read books come first."
      }
    >
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search title or author"
        placeholderTextColor={tc(colors.slate400)}
        style={styles.input}
      />
      <ScrollView style={{ marginTop: 10 }} keyboardShouldPersistTaps="handled">
        {list.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => pick(b)}
            disabled={!!busy}
            style={({ pressed }) => [
              styles.pickRow,
              pressed && { opacity: 0.7 },
            ]}
          >
            <MiniCover book={b} width={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pickTitle} numberOfLines={1}>
                {b.title}
              </Text>
              <Text style={styles.small} numberOfLines={1}>
                {b.author ?? "Unknown author"} · {metaFor(b.user_id).label}
                &apos;s shelf
              </Text>
            </View>
            <Text style={styles.pickGo}>
              {busy === b.id ? "…" : changeFor && b.id === changeFor.book_id ? "Current" : "Pick"}
            </Text>
          </Pressable>
        ))}
        {!list.length && <Text style={styles.small}>No books match.</Text>}
      </ScrollView>
    </Sheet>
  );
}

// ------------------------------------------------------------
// My page (and rating at the end)
// ------------------------------------------------------------

const RATINGS = [1, 2, 3, 3.5, 4, 4.5, 5];

function ProgressSheet({
  open,
  onClose,
  club,
  page: startPage,
  chapter: startChapter,
  rating: startRating,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  club: Club;
  page: number;
  chapter: string;
  rating: number | null;
  showToast: Toast;
}) {
  const total = club.total_pages;
  const [page, setPage] = useState(String(startPage || ""));
  const [chapter, setChapter] = useState(startChapter);
  const [rating, setRating] = useState<number | null>(startRating);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPage(String(startPage || ""));
    setChapter(startChapter);
    setRating(startRating);
  }, [open, startPage, startChapter, startRating]);

  const n = Math.max(
    0,
    Math.min(total ?? 100000, Number(page.replace(/\D/g, "")) || 0),
  );
  const done = !!total && n >= total;

  async function save() {
    setSaving(true);
    try {
      await saveClubProgress(
        club.id,
        n,
        chapter.trim() || null,
        done ? rating : null,
      );
      showToast("success", done ? "Finished!" : "Progress saved.");
      onClose();
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const bump = (d: number) =>
    setPage(String(Math.max(0, Math.min(total ?? 100000, n + d))));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Where are you?"
      subtitle={club.title}
    >
      <View>
        <View style={styles.pageRow}>
          <Pressable onPress={() => bump(-10)} style={styles.bumpBtn}>
            <Text style={styles.bumpText}>−10</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: "center" }}>
            <TextInput
              value={page}
              onChangeText={(v) => setPage(v.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={tc(colors.slate400)}
              style={styles.pageInput}
              accessibilityLabel="Page"
            />
            <Text style={styles.small}>
              {total ? `of ${total} pages` : "page"}
            </Text>
          </View>
          <Pressable onPress={() => bump(10)} style={styles.bumpBtn}>
            <Text style={styles.bumpText}>+10</Text>
          </Pressable>
        </View>
        {total ? (
          <Pressable
            onPress={() => setPage(String(total))}
            style={{ alignSelf: "center", marginTop: 6 }}
          >
            <Text style={styles.link}>I&apos;ve finished it</Text>
          </Pressable>
        ) : null}
        <TextInput
          value={chapter}
          onChangeText={setChapter}
          placeholder="Chapter (optional), e.g. Ch 12"
          placeholderTextColor={tc(colors.slate400)}
          maxLength={40}
          style={[styles.input, { marginTop: 14 }]}
        />
        {done && (
          <Animated.View entering={FadeIn} style={{ marginTop: 14 }}>
            <Text style={styles.label}>Your rating</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {RATINGS.map((r) => (
                <Chip
                  key={r}
                  label={`${stars(r)} ${r}`}
                  active={rating === r}
                  onPress={() => setRating(r)}
                />
              ))}
            </View>
          </Animated.View>
        )}
        <FunButton
          label="Save"
          kind="navy"
          onPress={save}
          busy={saving}
          style={{ marginTop: 18 }}
        />
      </View>
    </Sheet>
  );
}

// ------------------------------------------------------------
// Spoiler-safe notes
// ------------------------------------------------------------

function NotesSheet({
  open,
  onClose,
  club,
  myPage,
  userId,
  metaFor,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  club: Club;
  myPage: number;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  const [notes, setNotes] = useState<ClubNote[] | null>(null);
  const [body, setBody] = useState("");
  const [page, setPage] = useState(String(myPage || ""));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPage(String(myPage || ""));
    loadClubNotes(club.id, myPage)
      .then(setNotes)
      .catch((e) => {
        setNotes([]);
        showToast("error", (e as Error).message);
      });
  }, [open, club.id, myPage, showToast]);

  async function add() {
    const text = body.trim();
    if (!text) return;
    setSaving(true);
    try {
      const p = Math.min(club.total_pages ?? 100000, Number(page) || 0);
      await addClubNote(club.id, p, text);
      setBody("");
      setNotes(await loadClubNotes(club.id, myPage));
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const locked = notes?.filter((n) => n.locked).length ?? 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Club notes"
      subtitle={`Notes past page ${myPage || 0} stay hidden until you get there. No spoilers!`}
    >
      <View>
        <ScrollView
          style={{ maxHeight: 340 }}
          keyboardShouldPersistTaps="handled"
        >
          {notes === null ? (
            <Text style={styles.small}>Loading…</Text>
          ) : notes.length === 0 ? (
            <Text style={styles.small}>No notes yet. Leave the first one!</Text>
          ) : (
            notes.map((n) => (
              <View
                key={n.id}
                style={[styles.note, n.locked && styles.noteLocked]}
              >
                <View style={styles.noteHead}>
                  <Avatar
                    name={metaFor(n.user_id).name}
                    color={tc(metaFor(n.user_id).color)}
                    imageUrl={metaFor(n.user_id).avatarUrl}
                    size="sm"
                  />
                  <Text style={styles.noteWho}>
                    {n.user_id === userId ? "You" : metaFor(n.user_id).label}
                  </Text>
                  <Text style={styles.notePage}>p. {n.page}</Text>
                </View>
                {n.locked ? (
                  <View style={styles.lockedRow}>
                    <FamIcon name="lock" size={14} color={colors.slate400} />
                    <Text style={styles.lockedText}>
                      Unlocks when you reach page {n.page}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.noteBody}>{n.body}</Text>
                )}
              </View>
            ))
          )}
        </ScrollView>
        {locked > 0 && (
          <Text style={[styles.small, { marginTop: 6 }]}>
            {locked} note{locked === 1 ? "" : "s"} waiting further on.
          </Text>
        )}
        <View style={styles.composer}>
          <TextInput
            value={page}
            onChangeText={(v) => setPage(v.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            placeholder="Page"
            placeholderTextColor={tc(colors.slate400)}
            style={[styles.input, { width: 76 }]}
            accessibilityLabel="Page this note is about"
          />
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What do you think so far?"
            placeholderTextColor={tc(colors.slate400)}
            maxLength={1000}
            multiline
            style={[
              styles.input,
              { flex: 1, height: undefined, minHeight: 48, paddingTop: 13 },
            ]}
          />
        </View>
        <FunButton
          label="Post note"
          kind="navy"
          onPress={add}
          busy={saving}
          disabled={!body.trim()}
          style={{ marginTop: 10 }}
        />
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  empty: { alignItems: "center", gap: 10, marginTop: 10 },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.slate600,
    textAlign: "center",
  },
  bookRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    marginTop: 14,
  },
  bookTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    lineHeight: 24,
    color: colors.navy,
  },
  bookAuthor: { fontSize: 13.5, color: colors.slate500 },
  small: {
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.slate500,
  },
  track: { height: 74, marginTop: 14, marginHorizontal: 12 },
  trackLine: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 34,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(15,23,42,0.1)",
  },
  marker: { position: "absolute", marginLeft: -13 },
  trackEnd: {
    position: "absolute",
    bottom: 0,
    fontSize: 11,
    color: colors.slate400,
  },
  trackEndRow: {
    position: "absolute",
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  trackEndText: { fontSize: 11, color: colors.slate400 },
  personRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  personName: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.navy,
  },
  personPage: { fontSize: 13, color: colors.slate600 },
  group: {
    marginTop: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.card,
  },
  groupText: {
    fontSize: 13.5,
    color: colors.navy,
    textAlign: "center",
    fontWeight: "600",
  },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  pastLabel: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate400,
  },
  pastRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  past: { flex: 1, fontSize: 13.5, color: colors.slate600 },
  pastDelete: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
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
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  pickTitle: { fontFamily: fonts.serif, fontSize: 15, color: colors.navy },
  pickGo: { fontSize: 14, fontWeight: "700", color: colors.sageDark },
  pageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bumpBtn: {
    width: 58,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  bumpText: { fontSize: 15, fontWeight: "700", color: colors.navy },
  pageInput: {
    fontFamily: fonts.serif,
    fontSize: 34,
    color: colors.navy,
    textAlign: "center",
    minWidth: 100,
    padding: 0,
  },
  link: { fontSize: 14, fontWeight: "600", color: colors.sageDark },
  label: {
    marginBottom: 6,
    fontSize: 11.5,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate500,
    textTransform: "uppercase",
  },
  note: {
    padding: 12,
    borderRadius: 16,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  noteLocked: { backgroundColor: "rgba(15,23,42,0.04)", borderStyle: "dashed" },
  noteHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  noteWho: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.navy },
  notePage: { fontSize: 12, fontWeight: "600", color: colors.slate400 },
  noteBody: { marginTop: 6, fontSize: 14, lineHeight: 20, color: colors.navy },
  lockedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  lockedText: { fontSize: 13, color: colors.slate500, fontStyle: "italic" },
  composer: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    alignItems: "flex-start",
  },
}));