// src/components/family/fun/ShareTab.tsx
// The Family page's "Share" tab:
//   - Recommendations for you ("You should read this"), with Borrow it
//   - Lending: requests, books you've borrowed, books you've lent, with due dates
//   - Gift ideas: everyone's wishlists with secret "I'm getting this" claims
//   - Taste match: whose moods match yours, and their best books you don't have
//   - Whether your review text is shared with family

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import Archie from "@/components/archie/Archie";
import Sheet from "@/components/book/Sheet";
import Avatar from "@/components/family/Avatar";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { addDays, localDateString } from "@/lib/diary";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import {
  awardBadge,
  claimWish,
  dueLabel,
  lendBook,
  loadOverview,
  loadWishlists,
  loanAction,
  moodWord,
  onFamilyChange,
  recommend,
  requestLoan,
  setShareReviewText,
  stars,
  tasteMatches,
  updateRec,
  type Loan,
  type Overview,
  type WishItem,
} from "@/lib/familyFun";
import { FocusSection } from "./focus";
import { FamIcon } from "./icons";
import { CardHead, Chip, Empty, FunButton, FunCard, MiniCover } from "./ui";

type Toast = (type: "success" | "error", message: string) => void;

const DUE_OPTIONS = [
  { label: "1 week", days: 7 },
  { label: "2 weeks", days: 14 },
  { label: "3 weeks", days: 21 },
  { label: "1 month", days: 30 },
];

export default function ShareTab({
  userId,
  memberIds,
  metaFor,
  books,
  showToast,
  refreshKey,
}: {
  userId: string;
  memberIds: string[];
  metaFor: (id: string) => MemberMeta;
  books: FamilyBook[];
  showToast: Toast;
  refreshKey: number;
}) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [wishes, setWishes] = useState<WishItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [recSheet, setRecSheet] = useState(false);
  const [lendSheet, setLendSheet] = useState(false);
  const [accepting, setAccepting] = useState<Loan | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, w] = await Promise.all([loadOverview(), loadWishlists()]);
      setOv(o);
      setWishes(w);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load, refreshKey]);
  useEffect(() => onFamilyChange(load), [load]);

  const today = localDateString();
  const myBooks = useMemo(
    () => books.filter((b) => b.user_id === userId),
    [books, userId],
  );
  const taste = useMemo(
    () => (ov ? tasteMatches(ov, userId, books) : []),
    [ov, userId, books],
  );

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) showToast("success", done);
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (error && !ov)
    return (
      <FunCard>
        <Text style={styles.muted}>{error}</Text>
        <FunButton
          label="Try again"
          small
          onPress={load}
          style={{ marginTop: 10, alignSelf: "flex-start" }}
        />
      </FunCard>
    );
  if (!ov) return <View style={[styles.skeleton, { marginTop: 16 }]} />;

  const loans = ov.loans;
  const askedOfMe = loans.filter(
    (l) => l.status === "requested" && l.owner_id === userId,
  );
  const borrowed = loans.filter(
    (l) => l.status === "lent" && l.borrower_id === userId,
  );
  const lentOut = loans.filter(
    (l) => l.status === "lent" && l.owner_id === userId,
  );
  const waiting = loans.filter(
    (l) => l.status === "requested" && l.borrower_id === userId,
  );
  const loanedBookIds = new Set(
    loans
      .filter((l) => l.status === "requested" || l.status === "lent")
      .map((l) => l.book.id),
  );
  const others = memberIds.filter((id) => id !== userId);

  // Wishlists grouped by person
  const byPerson = new Map<string, WishItem[]>();
  for (const w of wishes ?? [])
    byPerson.set(w.user_id, [...(byPerson.get(w.user_id) ?? []), w]);

  return (
    <View>
      {/* ---------------- Recommendations (a recommendation notification jumps here) ---------------- */}
      <FocusSection id="recs">
        <FunCard tone="lilac">
          <CardHead
            icon="envelope"
            title="You should read this"
            sub={
              ov.recs.length
                ? "Books your family thinks you'll love"
                : "Send a book from your shelf to someone in the family"
            }
            right={
              others.length ? (
                <FunButton
                  label="+ Recommend"
                  kind="navy"
                  small
                  onPress={() => setRecSheet(true)}
                />
              ) : undefined
            }
          />
          {ov.recs.length === 0 ? (
            <Empty text="No recommendations waiting for you. When someone sends one, it lands here with a Borrow it button." />
          ) : (
            ov.recs.map((r) => {
              const from = metaFor(r.from_user);
              const asked = loanedBookIds.has(r.book.id ?? "");
              return (
                <View key={r.id} style={styles.recRow}>
                  <MiniCover book={r.book} width={54} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.bookTitle} numberOfLines={2}>
                      {r.book.title}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      from {from.name.replace(/^@/, "")}
                    </Text>
                    {!!r.note && <Text style={styles.quote}>“{r.note}”</Text>}
                    <View style={styles.btnRow}>
                      <FunButton
                        label={asked ? "Requested" : "Borrow it"}
                        kind="sage"
                        small
                        disabled={asked}
                        busy={busy === `b${r.id}`}
                        onPress={() =>
                          run(
                            `b${r.id}`,
                            async () => {
                              await requestLoan(
                                r.book.id!,
                                "Saw your recommendation",
                              );
                              await updateRec(r.id, "borrowed");
                            },
                            `Asked ${from.name.replace(/^@/, "")} to borrow it.`,
                          )
                        }
                      />
                      <FunButton
                        label="Not for me"
                        kind="ghost"
                        small
                        busy={busy === `d${r.id}`}
                        onPress={() =>
                          run(`d${r.id}`, () => updateRec(r.id, "dismissed"))
                        }
                      />
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </FunCard>
      </FocusSection>

      {/* ---------------- Lending (borrow request and loan notifications jump here) ---------------- */}
      <FocusSection id="lending">
        <FunCard>
          <CardHead
            icon="swap"
            title="Lending"
            sub="Who has your books, and who you owe"
            right={
              others.length && myBooks.length ? (
                <FunButton
                  label="+ Lend"
                  kind="outline"
                  small
                  onPress={() => setLendSheet(true)}
                />
              ) : undefined
            }
          />
          {!askedOfMe.length &&
            !borrowed.length &&
            !lentOut.length &&
            !waiting.length && (
              <Empty text="Nothing lent or borrowed. Tap a book on someone's shelf to ask to borrow it." />
            )}
          {askedOfMe.length > 0 && (
            <Text style={styles.group}>ASKED TO BORROW FROM YOU</Text>
          )}
          {askedOfMe.map((l) => (
            <LoanRow
              key={l.id}
              l={l}
              who={metaFor(l.borrower_id)}
              line={`${metaFor(l.borrower_id).label} would like to borrow it`}
              note={l.note}
            >
              <FunButton
                label="Lend it"
                kind="sage"
                small
                onPress={() => setAccepting(l)}
              />
              <FunButton
                label="Not now"
                kind="ghost"
                small
                busy={busy === `x${l.id}`}
                onPress={() =>
                  run(`x${l.id}`, () => loanAction(l.id, "decline"))
                }
              />
            </LoanRow>
          ))}
          {borrowed.length > 0 && (
            <Text style={styles.group}>YOU&apos;VE BORROWED</Text>
          )}
          {borrowed.map((l) => (
            <LoanRow
              key={l.id}
              l={l}
              who={metaFor(l.owner_id)}
              line={`From ${metaFor(l.owner_id).label}`}
              due={dueLabel(l.due_on, today)}
              overdue={!!l.due_on && l.due_on < today}
            >
              <FunButton
                label="I've given it back"
                kind="outline"
                small
                busy={busy === `r${l.id}`}
                onPress={() =>
                  run(
                    `r${l.id}`,
                    () => loanAction(l.id, "returned"),
                    "Marked as returned. Thanks for sharing!",
                  )
                }
              />
            </LoanRow>
          ))}
          {lentOut.length > 0 && <Text style={styles.group}>LENT OUT</Text>}
          {lentOut.map((l) => (
            <LoanRow
              key={l.id}
              l={l}
              who={metaFor(l.borrower_id)}
              line={`With ${metaFor(l.borrower_id).label}`}
              due={dueLabel(l.due_on, today)}
              overdue={!!l.due_on && l.due_on < today}
            >
              <FunButton
                label="It's back"
                kind="sage"
                small
                busy={busy === `r${l.id}`}
                onPress={() =>
                  run(
                    `r${l.id}`,
                    () => loanAction(l.id, "returned"),
                    "Welcome home, book!",
                  )
                }
              />
              <FunButton
                label="+1 week"
                kind="ghost"
                small
                busy={busy === `e${l.id}`}
                onPress={() =>
                  run(
                    `e${l.id}`,
                    () =>
                      loanAction(
                        l.id,
                        "extend",
                        addDays(
                          l.due_on && l.due_on > today ? l.due_on : today,
                          7,
                        ),
                      ),
                    "Due date moved a week.",
                  )
                }
              />
            </LoanRow>
          ))}
          {waiting.length > 0 && (
            <Text style={styles.group}>WAITING FOR AN ANSWER</Text>
          )}
          {waiting.map((l) => (
            <LoanRow
              key={l.id}
              l={l}
              who={metaFor(l.owner_id)}
              line={`Asked ${metaFor(l.owner_id).label}`}
            >
              <FunButton
                label="Cancel"
                kind="ghost"
                small
                busy={busy === `c${l.id}`}
                onPress={() =>
                  run(`c${l.id}`, () => loanAction(l.id, "cancel"))
                }
              />
            </LoanRow>
          ))}
        </FunCard>
      </FocusSection>

      {/* ---------------- Gift ideas ---------------- */}
      <FunCard tone="gold">
        <CardHead
          icon="gift"
          title="Gift ideas"
          sub="Everyone's wishlist. Claims are secret: the person never sees them."
        />
        {wishes === null ? (
          <Empty text="Loading wishlists…" />
        ) : byPerson.size === 0 ? (
          <Empty text="Nobody else has anything on their wishlist yet." />
        ) : (
          [...byPerson.entries()].map(([uid, items]) => {
            const meta = metaFor(uid);
            return (
              <View key={uid} style={{ marginTop: 14 }}>
                <View style={styles.personHead}>
                  <Avatar
                    name={meta.name}
                    color={tc(meta.color)}
                    imageUrl={meta.avatarUrl}
                    size="sm"
                  />
                  <Text style={styles.personName}>
                    {meta.label}&apos;s wishlist
                  </Text>
                  <Text style={styles.muted}>{items.length}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10, paddingTop: 10 }}
                >
                  {items.map((w) => {
                    const mine = w.claimed_by === userId;
                    const taken = !!w.claimed_by && !mine;
                    const owners = w.owned_by.filter((o) => o !== uid);
                    const theyOwn = w.owned_by.includes(uid);
                    return (
                      <View
                        key={w.id}
                        style={[styles.wish, mine && styles.wishMine]}
                      >
                        <MiniCover
                          book={{
                            id: null,
                            title: w.title,
                            author: w.author,
                            cover_url: w.cover_url,
                          }}
                          width={70}
                        />
                        <Text style={styles.wishTitle} numberOfLines={2}>
                          {w.title}
                        </Text>
                        {theyOwn ? (
                          <View style={styles.warnRow}>
                            <FamIcon name="warning" size={13} color="#8a5a12" />
                            <Text style={styles.warn}>
                              They already have it
                            </Text>
                          </View>
                        ) : owners.length ? (
                          <Text style={styles.warn}>
                            {owners.map((o) => metaFor(o).label).join(", ")}{" "}
                            {owners.length === 1 && owners[0] === userId
                              ? "own"
                              : "owns"}{" "}
                            it: lend instead?
                          </Text>
                        ) : null}
                        {taken ? (
                          <View style={styles.warnRow}>
                            <FamIcon
                              name="gift"
                              size={14}
                              color={colors.slate500}
                            />
                            <Text style={styles.taken}>
                              Someone&apos;s getting this
                            </Text>
                          </View>
                        ) : (
                          <FunButton
                            label={mine ? "Claimed by you" : "I'm getting this"}
                            kind={mine ? "sage" : "outline"}
                            small
                            busy={busy === `w${w.id}`}
                            onPress={() =>
                              run(`w${w.id}`, async () => {
                                await claimWish(w.id, !mine);
                                setWishes((list) =>
                                  (list ?? []).map((x) =>
                                    x.id === w.id
                                      ? {
                                          ...x,
                                          claimed_by: mine ? null : userId,
                                        }
                                      : x,
                                  ),
                                );
                              })
                            }
                          />
                        )}
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            );
          })
        )}
      </FunCard>

      {/* ---------------- Taste match ---------------- */}
      <FunCard tone="sage">
        <CardHead
          icon="sparkles"
          title="Taste match"
          sub="How alike your moods are, from the mood tags on your books"
        />
        {taste.length === 0 ||
        taste.every((t) => t.percent === 0 && !t.picks.length) ? (
          <View style={{ alignItems: "center", gap: 6, marginTop: 10 }}>
            <Archie mood="happy" size={56} still />
            <Empty text="Tag moods on your books (cosy, dark, funny…) and I'll find who in the family reads like you." />
          </View>
        ) : (
          taste.map((t) => {
            const meta = metaFor(t.user_id);
            return (
              <View key={t.user_id} style={styles.taste}>
                <View style={styles.tasteHead}>
                  <Avatar
                    name={meta.name}
                    color={tc(meta.color)}
                    imageUrl={meta.avatarUrl}
                    size="md"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tasteText}>
                      You and {meta.name.replace(/^@/, "")} share{" "}
                      <Text style={styles.pct}>{t.percent}%</Text> of your moods
                    </Text>
                    {!!t.sharedMood && t.picks.length > 0 && (
                      <Text style={styles.muted}>
                        Try their top-rated {moodWord(t.sharedMood)} books
                      </Text>
                    )}
                  </View>
                </View>
                <View style={styles.meter}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${t.percent}%`,
                        backgroundColor: bg(meta.color),
                      },
                    ]}
                  />
                </View>
                {t.picks.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10, paddingTop: 10 }}
                  >
                    {t.picks.map((b) => (
                      <View key={b.id ?? b.title} style={{ width: 76 }}>
                        <MiniCover book={b} width={76} />
                        <Text style={styles.pickTitle} numberOfLines={2}>
                          {b.title}
                        </Text>
                        <Text style={styles.pickStars}>{stars(b.rating)}</Text>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </View>
            );
          })
        )}
      </FunCard>

      {/* ---------------- Privacy ---------------- */}
      <FunCard>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Share my review text</Text>
            <Text style={styles.muted}>
              Your family sees your star ratings on their book pages. Turn this
              off to keep the words you write private.
            </Text>
          </View>
          <Switch
            value={ov.share_review_text}
            onValueChange={(v) => {
              setOv({ ...ov, share_review_text: v });
              run("prefs", () => setShareReviewText(v));
            }}
            trackColor={{ true: bg(colors.sage), false: bg("#d6d3cc") }}
            thumbColor="#fff"
            accessibilityLabel="Share my review text with family"
          />
        </View>
      </FunCard>

      <RecommendSheet
        open={recSheet}
        onClose={() => setRecSheet(false)}
        myBooks={myBooks}
        others={others}
        metaFor={metaFor}
        showToast={showToast}
      />
      <LendSheet
        open={lendSheet}
        onClose={() => setLendSheet(false)}
        myBooks={myBooks.filter((b) => !loanedBookIds.has(b.id))}
        others={others}
        metaFor={metaFor}
        showToast={showToast}
      />
      <Sheet
        open={!!accepting}
        onClose={() => setAccepting(null)}
        title="Lend it"
        subtitle={
          accepting ? `When should "${accepting.book.title}" come back?` : ""
        }
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DUE_OPTIONS.map((d) => (
            <FunButton
              key={d.days}
              label={d.label}
              kind="outline"
              small
              busy={busy === `a${d.days}`}
              onPress={() =>
                accepting &&
                run(
                  `a${d.days}`,
                  async () => {
                    await loanAction(
                      accepting.id,
                      "accept",
                      addDays(today, d.days),
                    );
                    awardBadge("first_loan").catch(() => {});
                    setAccepting(null);
                  },
                  "Lent! They'll get a reminder before it's due.",
                )
              }
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

// ------------------------------------------------------------

function LoanRow({
  l,
  who,
  line,
  note,
  due,
  overdue,
  children,
}: {
  l: Loan;
  who: MemberMeta;
  line: string;
  note?: string | null;
  due?: string;
  overdue?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.loan}>
      <MiniCover book={l.book} width={46} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.bookTitle} numberOfLines={1}>
          {l.book.title}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            marginTop: 2,
          }}
        >
          <Avatar
            name={who.name}
            color={tc(who.color)}
            imageUrl={who.avatarUrl}
            size="sm"
          />
          <Text style={styles.muted} numberOfLines={1}>
            {line}
          </Text>
        </View>
        {!!note && <Text style={styles.quote}>“{note}”</Text>}
        {!!due && (
          <Text style={[styles.due, overdue && styles.overdue]}>{due}</Text>
        )}
        <View style={styles.btnRow}>{children}</View>
      </View>
    </View>
  );
}

function PickBook({
  books,
  value,
  onChange,
}: {
  books: FamilyBook[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const list = books
    .filter(
      (b) =>
        !t ||
        b.title.toLowerCase().includes(t) ||
        (b.author ?? "").toLowerCase().includes(t),
    )
    .slice(0, 30);
  return (
    <View>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search your shelf"
        placeholderTextColor={tc(colors.slate400)}
        style={styles.input}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingVertical: 10 }}
      >
        {list.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => onChange(b.id)}
            style={[styles.pick, value === b.id && styles.pickOn]}
            accessibilityState={{ selected: value === b.id }}
          >
            <MiniCover book={b} width={64} />
            <Text style={styles.pickTitle} numberOfLines={2}>
              {b.title}
            </Text>
          </Pressable>
        ))}
        {!list.length && <Text style={styles.muted}>No books match.</Text>}
      </ScrollView>
    </View>
  );
}

function PickPerson({
  ids,
  value,
  onChange,
  metaFor,
}: {
  ids: string[];
  value: string | null;
  onChange: (id: string) => void;
  metaFor: (id: string) => MemberMeta;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {ids.map((id) => (
        <Chip
          key={id}
          label={metaFor(id).label}
          active={value === id}
          onPress={() => onChange(id)}
        />
      ))}
    </View>
  );
}

function RecommendSheet({
  open,
  onClose,
  myBooks,
  others,
  metaFor,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  myBooks: FamilyBook[];
  others: string[];
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  const [book, setBook] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(
    others.length === 1 ? others[0] : null,
  );
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  // Books you've read first: they're the ones you can vouch for
  const sorted = useMemo(
    () =>
      [...myBooks].sort(
        (a, b) =>
          Number(b.status === "finished") - Number(a.status === "finished"),
      ),
    [myBooks],
  );

  async function send() {
    if (!book || !to) return;
    setSaving(true);
    try {
      await recommend(to, book, note.trim());
      awardBadge("first_rec").catch(() => {});
      showToast("success", `Sent to ${metaFor(to).name.replace(/^@/, "")}`);
      setBook(null);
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
      title="Recommend a book"
      subtitle="It lands in their Share tab with a Borrow it button."
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Book</Text>
        <PickBook books={sorted} value={book} onChange={setBook} />
        <Text style={styles.label}>For</Text>
        <PickPerson
          ids={others}
          value={to}
          onChange={setTo}
          metaFor={metaFor}
        />
        <Text style={styles.label}>Why they'll love it (optional)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="The ending made me cry"
          placeholderTextColor={tc(colors.slate400)}
          maxLength={280}
          style={styles.input}
        />
        <FunButton
          label="Send recommendation"
          kind="navy"
          onPress={send}
          busy={saving}
          disabled={!book || !to}
          style={{ marginTop: 16 }}
        />
      </ScrollView>
    </Sheet>
  );
}

function LendSheet({
  open,
  onClose,
  myBooks,
  others,
  metaFor,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  myBooks: FamilyBook[];
  others: string[];
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  const [book, setBook] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(
    others.length === 1 ? others[0] : null,
  );
  const [days, setDays] = useState(21);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!book || !to) return;
    setSaving(true);
    try {
      await lendBook(book, to, addDays(localDateString(), days));
      awardBadge("first_loan").catch(() => {});
      showToast("success", "Lent! They'll get a reminder before it's due.");
      setBook(null);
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
      title="Lend a book"
      subtitle="Keep track of who has it and when it comes back."
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Book</Text>
        <PickBook books={myBooks} value={book} onChange={setBook} />
        <Text style={styles.label}>To</Text>
        <PickPerson
          ids={others}
          value={to}
          onChange={setTo}
          metaFor={metaFor}
        />
        <Text style={styles.label}>Back in</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DUE_OPTIONS.map((d) => (
            <Chip
              key={d.days}
              label={d.label}
              active={days === d.days}
              onPress={() => setDays(d.days)}
            />
          ))}
        </View>
        <FunButton
          label="Lend it"
          kind="sage"
          onPress={save}
          busy={saving}
          disabled={!book || !to}
          style={{ marginTop: 16 }}
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  skeleton: {
    height: 200,
    borderRadius: 24,
    backgroundColor: "rgba(15,23,42,0.06)",
  },
  muted: { fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  recRow: { flexDirection: "row", gap: 12, marginTop: 14 },
  bookTitle: {
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 20,
    color: colors.navy,
  },
  quote: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: colors.slate600,
    fontStyle: "italic",
  },
  btnRow: { flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" },
  group: {
    marginTop: 14,
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate400,
  },
  loan: { flexDirection: "row", gap: 12, marginTop: 10 },
  due: {
    marginTop: 4,
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.sageDark,
  },
  overdue: { color: "#b0563f" },
  personHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  personName: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.navy,
  },
  wish: {
    width: 160,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    gap: 6,
  },
  wishMine: { borderWidth: 1.5, borderColor: colors.sage },
  wishTitle: {
    fontFamily: fonts.serif,
    fontSize: 13.5,
    lineHeight: 17,
    color: colors.navy,
    minHeight: 34,
  },
  warn: { flexShrink: 1, fontSize: 11.5, lineHeight: 15, color: "#8a5a12" },
  warnRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  taken: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate500,
    paddingVertical: 8,
  },
  taste: {
    marginTop: 14,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
  },
  tasteHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  tasteText: { fontSize: 14, lineHeight: 19, color: colors.navy },
  pct: { fontFamily: fonts.serif, fontSize: 17, color: colors.sageDark },
  meter: {
    height: 8,
    borderRadius: 4,
    marginTop: 10,
    backgroundColor: "rgba(15,23,42,0.07)",
    overflow: "hidden",
  },
  meterFill: { height: "100%", borderRadius: 4 },
  pickTitle: {
    marginTop: 5,
    fontSize: 11.5,
    lineHeight: 14,
    color: colors.navy,
  },
  pickStars: { fontSize: 11, color: colors.gold },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: 2,
  },
  label: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 11.5,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate500,
    textTransform: "uppercase",
  },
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
  pick: {
    width: 80,
    padding: 6,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  pickOn: { borderColor: colors.sage, backgroundColor: colors.sageSoft },
}));