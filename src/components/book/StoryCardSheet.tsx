// src/components/book/StoryCardSheet.tsx
// Make the Instagram-story image for a book, in the "Book Twelve · 2026" style,
// the same as the website:
//   - "What it's about" card (when you start it) or "My review" card (when you finish)
//   - book number and year filled in for you, genre labels with arrows
//   - your star rating added automatically
//   - your private review and journal notes to write from, and the publisher's blurb
// What you write is saved per book, so you can come back to it.
// Phones: Write / Preview & share tabs. Tablets: preview beside the form.

import {
  Canvas,
  Image as SkiaImage,
  useTypeface,
  type SkImage,
} from "@shopify/react-native-skia";
import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fonts as appFonts,
  bg,
  colors,
  tc,
  themedStyles,
} from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import {
  CARD_H,
  CARD_W,
  cardFileName,
  cardPng,
  drawStoryCard,
  loadCoverImage,
  numberWords,
  type CardFonts,
  type CardKind,
} from "@/lib/storyCard";
import {
  ABOUT_STARTERS,
  fetchBlurb,
  GENRES,
  loadStoryCard,
  REVIEW_STARTERS,
  saveStoryCard,
  type Blurb,
  type StoryNote,
} from "@/lib/storyCardData";

const WIDE = 860;
const MAX_TEXT = 2000;

function locationLabel(chapter: string | null, page: number | null) {
  const c = chapter?.trim();
  const ch = c ? (/^\d+$/.test(c) ? `Chapter ${c}` : c) : "";
  if (ch && page != null) return `${ch}, p. ${page}`;
  return ch || (page != null ? `Page ${page}` : "");
}

const wordCount = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

type Props = {
  open: boolean;
  onClose: () => void;
  userId: string;
  book: { id: string; title: string; author: string | null };
  coverSources: string[];
  rating: number;
  privateReview: string;
  finishedYear: number | null;
  notes: StoryNote[];
  initialKind: CardKind;
  onToast: (type: "success" | "error", message: string) => void;
};

export default function StoryCardSheet(props: Props) {
  // The fonts are bundled with the app; Skia needs them before it can draw
  const heading = useTypeface(
    require("@expo-google-fonts/homemade-apple/400Regular/HomemadeApple_400Regular.ttf"),
  );
  const body = useTypeface(
    require("@expo-google-fonts/patrick-hand/400Regular/PatrickHand_400Regular.ttf"),
  );
  const year = useTypeface(
    require("@expo-google-fonts/playfair-display/400Regular/PlayfairDisplay_400Regular.ttf"),
  );
  const cardFonts = useMemo<CardFonts | null>(
    () => (heading && body && year ? { heading, body, year } : null),
    [heading, body, year],
  );
  if (!props.open) return null;
  return <Sheet {...props} cardFonts={cardFonts} />;
}

function Sheet({
  open,
  onClose,
  userId,
  book,
  coverSources,
  rating,
  privateReview,
  finishedYear,
  notes,
  initialKind,
  onToast,
  cardFonts,
}: Props & { cardFonts: CardFonts | null }) {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;

  // Card
  const [kind, setKind] = useState<CardKind>(initialKind);
  const [bookNumber, setBookNumber] = useState("");
  const [yearText, setYearText] = useState(
    String(finishedYear ?? new Date().getFullYear()),
  );
  const [tagLeft, setTagLeft] = useState("");
  const [tagRight, setTagRight] = useState("");
  const [aboutText, setAboutText] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [showRating, setShowRating] = useState(true);

  // Cover
  const [cover, setCover] = useState<SkImage | null>(null);
  const [coverOverride, setCoverOverride] = useState<string | null>(null);
  const [coverLoading, setCoverLoading] = useState(true);

  // State
  const [loaded, setLoaded] = useState(false);
  const [image, setImage] = useState<SkImage | null>(null);
  const [fits, setFits] = useState(true);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState("");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [exporting, setExporting] = useState<"" | "share" | "save" | "copy">(
    "",
  );

  // Writing help
  const [helpTab, setHelpTab] = useState<"mine" | "notes" | "blurb">("mine");
  const [blurb, setBlurb] = useState<Blurb | null>(null);
  const [blurbState, setBlurbState] = useState<
    "idle" | "loading" | "none" | "error"
  >("idle");
  const [previousText, setPreviousText] = useState<string | null>(null); // for "Undo"

  const selection = useRef({ start: 0, end: 0 });
  const textRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const text = kind === "about" ? aboutText : reviewText;
  const setText = kind === "about" ? setAboutText : setReviewText;
  const number =
    /^\d{1,3}$/.test(bookNumber) && Number(bookNumber) > 0
      ? Number(bookNumber)
      : null;
  const yearNum = /^\d{4}$/.test(yearText) ? Number(yearText) : null;
  const ratingShown =
    kind === "review" && showRating && rating > 0 ? rating : null;

  // ---------- Open: saved card and defaults ----------
  useEffect(() => {
    let alive = true;
    loadStoryCard(
      userId,
      book.id,
      finishedYear ?? new Date().getFullYear(),
    ).then(({ saved, suggestedNumber, error }) => {
      if (!alive) return;
      if (error) setSaveError(error);
      setBookNumber(
        saved?.book_number
          ? String(saved.book_number)
          : suggestedNumber
            ? String(suggestedNumber)
            : "",
      );
      setYearText(
        String(saved?.card_year ?? finishedYear ?? new Date().getFullYear()),
      );
      setTagLeft(saved?.tag_left ?? "");
      setTagRight(saved?.tag_right ?? "");
      setAboutText(saved?.about_text ?? "");
      setReviewText(saved?.review_text ?? privateReview.trim());
      setShowRating(saved?.show_rating ?? true);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, book.id]);

  // ---------- Cover ----------
  useEffect(() => {
    let alive = true;
    setCoverLoading(true);
    loadCoverImage(coverOverride ? [coverOverride] : coverSources).then(
      (img) => {
        if (!alive) return;
        setCover(img);
        setCoverLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [coverOverride, coverSources]);

  // ---------- Draw (a moment after each change, so typing stays smooth) ----------
  useEffect(() => {
    if (!cardFonts || !loaded || coverLoading) return;
    const t = setTimeout(() => {
      try {
        const result = drawStoryCard(cardFonts, {
          kind,
          bookNumber: number,
          year: yearNum,
          tagLeft,
          tagRight,
          text,
          rating: ratingShown,
          cover,
          title: book.title,
          author: book.author,
        });
        setImage(result.image);
        setFits(result.fits);
      } catch (e) {
        console.warn("Story card draw failed:", (e as Error).message);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [
    cardFonts,
    loaded,
    coverLoading,
    kind,
    number,
    yearNum,
    tagLeft,
    tagRight,
    text,
    ratingShown,
    cover,
    book.title,
    book.author,
  ]);

  // ---------- Save automatically, a moment after you stop typing ----------
  const save = useCallback(async () => {
    setSaveState("saving");
    try {
      await saveStoryCard(userId, book.id, {
        book_number: number,
        card_year: yearNum,
        tag_left: tagLeft,
        tag_right: tagRight,
        about_text: aboutText,
        review_text: reviewText,
        show_rating: showRating,
      });
      setSaveState("saved");
      setSaveError("");
      return true;
    } catch (e) {
      setSaveState("error");
      setSaveError((e as Error).message);
      return false;
    }
  }, [
    userId,
    book.id,
    number,
    yearNum,
    tagLeft,
    tagRight,
    aboutText,
    reviewText,
    showRating,
  ]);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(save, 1200);
    return () => clearTimeout(t);
  }, [loaded, save]);

  // ---------- Writing help ----------
  function insertText(snippet: string, asParagraph = true) {
    const current = text;
    const at = Math.min(
      selection.current.end || current.length,
      current.length,
    );
    const before = current.slice(0, at).replace(/\s+$/, "");
    const after = current.slice(at).replace(/^\s+/, "");
    const join = before ? (asParagraph ? "\n" : " ") : "";
    setText(
      `${before}${join}${snippet}${after ? ` ${after}` : ""}`.slice(
        0,
        MAX_TEXT,
      ),
    );
    const pos = (before + join + snippet).length;
    selection.current = { start: pos, end: pos };
    if (!wide)
      setTimeout(
        () => scrollRef.current?.scrollTo({ y: 0, animated: true }),
        50,
      );
  }

  function replaceText(next: string) {
    setPreviousText(text);
    setText(next.slice(0, MAX_TEXT));
  }

  async function findBlurb() {
    setBlurbState("loading");
    try {
      const found = await fetchBlurb(book.title, book.author);
      setBlurb(found);
      setBlurbState(found ? "idle" : "none");
    } catch {
      setBlurbState("error");
    }
  }

  function addTag(tag: string) {
    if (!tagLeft.trim()) setTagLeft(tag);
    else setTagRight(tag);
  }

  async function pickCover() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted)
      return showAlert(
        "Photo access is off",
        "You can turn it on for The Archive in your phone's settings.",
      );
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [2, 3],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0])
      setCoverOverride(result.assets[0].uri);
  }

  // ---------- Export ----------
  async function exportCard(how: "share" | "save" | "copy") {
    if (!image) return;
    setExporting(how);
    try {
      await save();
      if (how === "copy") {
        await Clipboard.setImageAsync(image.encodeToBase64());
        onToast("success", "Image copied. Paste it wherever you post.");
        return;
      }
      const file = new File(
        Paths.cache,
        cardFileName(book.title, kind, number),
      );
      if (file.exists) file.delete();
      file.create();
      await file.write(cardPng(image));

      if (how === "share") {
        if (!(await Sharing.isAvailableAsync()))
          throw new Error("Sharing isn't available on this device.");
        await Sharing.shareAsync(file.uri, {
          mimeType: "image/png",
          dialogTitle: book.title,
          UTI: "public.png",
        });
      } else {
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (!perm.granted) {
          showAlert(
            "Photo access is off",
            "Allow The Archive to add photos in your phone's settings, then try again.",
          );
          return;
        }
        await MediaLibrary.Asset.create(file.uri);
        onToast("success", "Saved to your photos.");
      }
    } catch (e) {
      console.warn("Story export failed:", (e as Error).message);
      onToast("error", "The image couldn't be made. Try again.");
    } finally {
      setExporting("");
    }
  }

  const noteList = useMemo(
    () =>
      [...notes].sort((a, b) => {
        if (a.page_number != null && b.page_number != null)
          return a.page_number - b.page_number;
        return a.entry_date.localeCompare(b.entry_date);
      }),
    [notes],
  );

  const close = () => {
    if (!exporting) onClose();
  };

  // ============================================================
  // Pieces
  // ============================================================

  // Preview size: as big as fits, never taller than the screen allows
  const previewW = Math.min(
    wide ? 320 : width - 80,
    ((wide ? height - 260 : height - 330) * 9) / 16,
    360,
  );
  const previewH = (previewW * 16) / 9;

  const preview = (
    <View style={{ alignItems: "center", gap: 10 }}>
      <View
        style={[styles.previewFrame, { width: previewW, height: previewH }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Preview of your ${kind === "about" ? "about the book" : "review"} story card`}
      >
        {image && (
          <Canvas style={{ width: previewW, height: previewH }}>
            <SkiaImage
              image={image}
              x={0}
              y={0}
              width={previewW}
              height={previewH}
              fit="cover"
            />
          </Canvas>
        )}
        {(!image || coverLoading) && (
          <View style={styles.previewLoading}>
            <ActivityIndicator color={tc(colors.navy)} />
          </View>
        )}
      </View>
      <Text style={styles.tiny}>
        {CARD_W} × {CARD_H}, sized for Instagram and WhatsApp stories
      </Text>
    </View>
  );

  const exportBar = (
    <View style={{ gap: 8, width: "100%", maxWidth: 340, alignSelf: "center" }}>
      <Pressable
        onPress={() => exportCard("share")}
        disabled={!!exporting || !image}
        style={({ pressed }) => [
          styles.btnSage,
          (!!exporting || !image) && { opacity: 0.5 },
          pressed && { opacity: 0.85 },
        ]}
        accessibilityRole="button"
      >
        {exporting === "share" ? (
          <ActivityIndicator size="small" color={tc("#fff")} />
        ) : (
          <Text style={styles.btnIcon}>↑</Text>
        )}
        <Text style={styles.btnSageText}>Share to stories</Text>
      </Pressable>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable
          onPress={() => exportCard("save")}
          disabled={!!exporting || !image}
          style={({ pressed }) => [
            styles.btnOutline,
            { flex: 1 },
            (!!exporting || !image) && { opacity: 0.5 },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
        >
          {exporting === "save" ? (
            <ActivityIndicator size="small" color={tc(colors.navy)} />
          ) : (
            <Text style={[styles.btnIcon, { color: tc(colors.navy) }]}>↓</Text>
          )}
          <Text style={styles.btnOutlineText}>Save to photos</Text>
        </Pressable>
        <Pressable
          onPress={() => exportCard("copy")}
          disabled={!!exporting || !image}
          style={({ pressed }) => [
            styles.btnOutline,
            (!!exporting || !image) && { opacity: 0.5 },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityRole="button"
        >
          {exporting === "copy" ? (
            <ActivityIndicator size="small" color={tc(colors.navy)} />
          ) : null}
          <Text style={styles.btnOutlineText}>Copy</Text>
        </Pressable>
      </View>
      <Text style={[styles.tiny, { textAlign: "center" }]}>
        Share opens your phone&apos;s share sheet: pick Instagram, then Stories.
      </Text>
    </View>
  );

  const helper = (
    <View style={styles.helper}>
      <View style={styles.helpTabs} accessibilityRole="tablist">
        {(
          [
            ["mine", kind === "review" ? "Your review" : "Your words"],
            ["notes", `Notes${notes.length ? ` (${notes.length})` : ""}`],
            ["blurb", "Blurb"],
          ] as const
        ).map(([id, label]) => (
          <Pressable
            key={id}
            onPress={() => setHelpTab(id)}
            style={[styles.helpTab, helpTab === id && styles.helpTabOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: helpTab === id }}
          >
            <Text
              style={[
                styles.helpTabText,
                helpTab === id && { color: tc(colors.navy) },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={{ padding: 14, gap: 14 }}>
        {helpTab === "mine" && (
          <>
            {kind === "review" && (
              <Text style={styles.small}>
                <Text style={styles.tiny}>Your rating </Text>
                {rating > 0 ? (
                  <Text style={{ color: tc("#8a6a22"), fontWeight: "600" }}>
                    {"★".repeat(Math.floor(rating))}
                    <Text style={{ color: tc("#cbd5e1") }}>
                      {"★".repeat(5 - Math.ceil(rating))}
                    </Text>{" "}
                    {Number(rating.toFixed(2))} of 5
                  </Text>
                ) : (
                  <Text style={{ color: tc(colors.slate400) }}>
                    Not rated yet. Rate it in the Review tab.
                  </Text>
                )}
              </Text>
            )}
            {privateReview.trim() ? (
              <>
                <Text style={styles.quote}>{privateReview.trim()}</Text>
                <View style={styles.chips}>
                  <Chip
                    label="+ Add to card"
                    tone="sage"
                    onPress={() => insertText(privateReview.trim())}
                  />
                  {text.trim() !== privateReview.trim() && (
                    <Chip
                      label="Replace card text with it"
                      onPress={() => replaceText(privateReview.trim())}
                    />
                  )}
                </View>
              </>
            ) : (
              <Text style={styles.muted}>
                You haven&apos;t written a private review yet. Your journal
                notes are in the Notes tab.
              </Text>
            )}
            <View>
              <Text style={[styles.tiny, { marginBottom: 8 }]}>Starters</Text>
              <View style={styles.chips}>
                {(kind === "review" ? REVIEW_STARTERS : ABOUT_STARTERS).map(
                  (s) => (
                    <Chip
                      key={s}
                      label={`+ ${s}`}
                      tone="lilac"
                      onPress={() =>
                        insertText(
                          s,
                          s !== "Overall," && s !== "Unfortunately,",
                        )
                      }
                    />
                  ),
                )}
              </View>
            </View>
          </>
        )}

        {helpTab === "notes" &&
          (noteList.length === 0 ? (
            <Text style={styles.muted}>
              No journal notes for this book yet. Notes you add while reading
              show up here to help you write.
            </Text>
          ) : (
            noteList.map((n) => {
              const where = locationLabel(n.chapter, n.page_number);
              return (
                <View key={n.id} style={styles.note}>
                  <View style={styles.noteHead}>
                    {!!where && (
                      <View style={styles.where}>
                        <Text style={styles.whereText}>{where}</Text>
                      </View>
                    )}
                    <Pressable
                      onPress={() => insertText(n.content.trim())}
                      hitSlop={8}
                      style={{ marginLeft: "auto", paddingHorizontal: 6 }}
                      accessibilityLabel={`Add this note${where ? ` from ${where}` : ""} to the card`}
                    >
                      <Text style={styles.addText}>+ Add</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.noteText}>{n.content}</Text>
                </View>
              );
            })
          ))}

        {helpTab === "blurb" && (
          <>
            {!blurb ? (
              <>
                <Text style={styles.muted}>
                  Get the publisher&apos;s description from Google Books to use
                  for &quot;what it&apos;s about&quot;, and genre ideas for the
                  labels.
                </Text>
                <Pressable
                  onPress={findBlurb}
                  disabled={blurbState === "loading"}
                  style={({ pressed }) => [
                    styles.btnOutline,
                    { alignSelf: "flex-start" },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  {blurbState === "loading" && (
                    <ActivityIndicator size="small" color={tc(colors.navy)} />
                  )}
                  <Text style={styles.btnOutlineText}>Find the blurb</Text>
                </Pressable>
                {blurbState === "none" && (
                  <Text style={styles.muted}>
                    Google Books doesn&apos;t have a description for this one.
                    Copy it from the back cover instead.
                  </Text>
                )}
                {blurbState === "error" && (
                  <Text style={styles.error}>
                    Google Books didn&apos;t respond. Try again in a moment.
                  </Text>
                )}
              </>
            ) : (
              <>
                <Text style={styles.quote}>{blurb.text}</Text>
                <View style={styles.chips}>
                  <Chip
                    label="Use as “what it’s about”"
                    tone="sage"
                    onPress={() => {
                      setKind("about");
                      setPreviousText(aboutText);
                      setAboutText(blurb.text.slice(0, MAX_TEXT));
                    }}
                  />
                </View>
                {blurb.categories.length > 0 && (
                  <View>
                    <Text style={[styles.tiny, { marginBottom: 8 }]}>
                      Genres from Google Books
                    </Text>
                    <View style={styles.chips}>
                      {blurb.categories.map((c) => (
                        <Chip
                          key={c}
                          label={`+ ${c}`}
                          onPress={() => addTag(c)}
                        />
                      ))}
                    </View>
                  </View>
                )}
                <Text style={styles.tiny}>
                  From Google Books. Check it, and trim spoilers.
                </Text>
              </>
            )}
          </>
        )}
      </View>
    </View>
  );

  const words = wordCount(text);
  const headingPreview = number
    ? `Book ${numberWords(number)}`
    : "Currently reading";

  const form = (
    <View style={{ gap: 22 }}>
      {/* Which card */}
      <View style={styles.kinds} accessibilityRole="radiogroup">
        {(
          [
            ["about", "What it's about", "When you start it"],
            ["review", "My review", "When you finish"],
          ] as const
        ).map(([value, label, hint]) => {
          const on = kind === value;
          return (
            <Pressable
              key={value}
              onPress={() => {
                setKind(value);
                setPreviousText(null);
              }}
              style={[styles.kind, on && styles.kindOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Text
                style={[
                  styles.kindTitle,
                  !on && { color: tc(colors.slate500) },
                ]}
              >
                {label}
              </Text>
              <Text style={styles.tiny}>{hint}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Heading */}
      <View>
        <View style={styles.pair}>
          <Field
            label="Book number"
            value={bookNumber}
            onChangeText={(v) =>
              setBookNumber(v.replace(/\D/g, "").slice(0, 3))
            }
            placeholder="12"
            numeric
          />
          <Field
            label="Year"
            value={yearText}
            onChangeText={(v) => setYearText(v.replace(/\D/g, "").slice(0, 4))}
            placeholder={String(new Date().getFullYear())}
            numeric
          />
        </View>
        <Text style={[styles.tiny, { marginTop: 6 }]}>
          Shows as{" "}
          <Text style={{ color: tc(colors.slate600), fontWeight: "600" }}>
            “{headingPreview}”
          </Text>
          {yearNum ? ` over ${yearNum}` : ""}. Leave the number empty for
          “Currently reading”.
        </Text>
      </View>

      {/* Labels */}
      <View>
        <View style={styles.pair}>
          <Field
            label="Left label"
            value={tagLeft}
            onChangeText={setTagLeft}
            placeholder="Romance"
            maxLength={40}
          />
          <Field
            label="Right label"
            value={tagRight}
            onChangeText={setTagRight}
            placeholder="Enemies-to-lovers"
            maxLength={40}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 6, paddingTop: 10, paddingRight: 10 }}
        >
          {GENRES.filter((g) => g !== tagLeft && g !== tagRight).map((g) => (
            <Chip key={g} label={`+ ${g}`} onPress={() => addTag(g)} />
          ))}
        </ScrollView>
      </View>

      {/* Rating */}
      {kind === "review" && (
        <View style={[styles.ratingRow, rating === 0 && { opacity: 0.6 }]}>
          <Text style={[styles.small, { flex: 1 }]}>
            {rating > 0 ? (
              <>
                Show my rating <Text style={{ color: tc("#c69a3d") }}>★</Text>{" "}
                {Number(rating.toFixed(2))}
              </>
            ) : (
              "Rate the book in the Review tab to add your stars"
            )}
          </Text>
          <Switch
            value={showRating && rating > 0}
            disabled={rating === 0}
            onValueChange={setShowRating}
            trackColor={{ true: bg(colors.sage), false: bg("#e2e8f0") }}
            thumbColor={tc("#fff")}
            accessibilityLabel="Show my rating on the card"
          />
        </View>
      )}

      {/* Words */}
      <View>
        <View style={styles.wordsHead}>
          <Text style={styles.label}>
            {kind === "about" ? "What it's about" : "Your review for the post"}
          </Text>
          <Text
            style={[
              styles.tiny,
              !fits && { color: tc("#a14e43"), fontWeight: "600" },
            ]}
            accessibilityLiveRegion="polite"
          >
            {words} words ·{" "}
            {fits ? "fits on the card" : "too long, trim it a little"}
          </Text>
        </View>
        <TextInput
          ref={textRef}
          value={text}
          onChangeText={(v) => setText(v.slice(0, MAX_TEXT))}
          onSelectionChange={(e) =>
            (selection.current = e.nativeEvent.selection)
          }
          multiline
          textAlignVertical="top"
          placeholder={
            kind === "about"
              ? "What's it about? A few lines, no spoilers. Tap Blurb below to start from the publisher's description."
              : "How was it? Start from your review or notes below, then make it sound like a post."
          }
          placeholderTextColor={tc(colors.slate400)}
          style={styles.textarea}
          accessibilityLabel={
            kind === "about" ? "What it's about" : "Your review for the post"
          }
          maxFontSizeMultiplier={1.4}
        />

        {previousText !== null && (
          <View style={{ marginTop: 8, alignItems: "flex-start" }}>
            <UndoButton
              onPress={() => (setText(previousText), setPreviousText(null))}
            />
          </View>
        )}
      </View>

      {/* Cover */}
      <View style={styles.coverRow}>
        <Text style={styles.tiny}>Cover</Text>
        <Pressable onPress={pickCover} hitSlop={8}>
          <Text style={styles.link}>Use a different image</Text>
        </Pressable>
        {!!coverOverride && (
          <Pressable onPress={() => setCoverOverride(null)} hitSlop={8}>
            <Text style={styles.tinyLink}>Back to the book cover</Text>
          </Pressable>
        )}
        {!coverLoading && !cover && (
          <Text style={styles.tiny}>
            No cover found, so the card shows the title instead.
          </Text>
        )}
      </View>
    </View>
  );

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={close}
      statusBarTranslucent={Platform.OS === "android"}
    >
      <SafeAreaView
        style={styles.screen}
        edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}
      >
        {/* Header */}
        <View style={styles.header}>
          {Platform.OS === "ios" && <View style={styles.grabber} />}
          <View style={styles.headRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Story card</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {book.title}
                <Text style={styles.tiny} accessibilityLiveRegion="polite">
                  {saveState === "saving"
                    ? "  · Saving…"
                    : saveState === "saved"
                      ? "  · Saved"
                      : saveState === "error"
                        ? "  · Not saved"
                        : ""}
                </Text>
              </Text>
            </View>
            <Pressable
              onPress={close}
              disabled={!!exporting}
              hitSlop={10}
              style={styles.close}
              accessibilityLabel="Close"
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          {!wide && (
            <View style={styles.viewTabs} accessibilityRole="tablist">
              {(["edit", "preview"] as const).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setView(v)}
                  style={[styles.viewTab, view === v && styles.viewTabOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: view === v }}
                >
                  <Text
                    style={[
                      styles.viewTabText,
                      view === v && { color: tc(colors.navy) },
                    ]}
                  >
                    {v === "edit" ? "Write" : "Preview & share"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {!!saveError && <Text style={styles.saveError}>{saveError}</Text>}

        {!loaded ? (
          <View
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <ActivityIndicator color={tc(colors.sage)} />
          </View>
        ) : wide ? (
          <View style={{ flex: 1, flexDirection: "row" }}>
            <ScrollView
              style={{ width: 380, flexGrow: 0 }}
              contentContainerStyle={{ padding: 24, gap: 18 }}
            >
              {preview}
              {exportBar}
            </ScrollView>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
              <ScrollView
                ref={scrollRef}
                contentContainerStyle={{ padding: 24, gap: 24 }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                {form}
                {helper}
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        ) : view === "preview" ? (
          <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
            {preview}
            {exportBar}
          </ScrollView>
        ) : (
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior="padding"
            keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}
          >
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={{
                padding: 20,
                gap: 24,
                paddingBottom: 30,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {form}
              {helper}
            </ScrollView>
            <View style={styles.footer}>
              <Pressable
                onPress={() => setView("preview")}
                style={({ pressed }) => [
                  styles.btnNavy,
                  { minHeight: 50 },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnNavyText}>Preview & share</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

// ============================================================
// Small pieces
// ============================================================

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  numeric,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  numeric?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tc("#cbd5e1")}
        keyboardType={numeric ? "number-pad" : "default"}
        autoCapitalize={numeric ? "none" : "words"}
        autoCorrect={false}
        maxLength={maxLength}
        style={styles.input}
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.3}
      />
    </View>
  );
}

function Chip({
  label,
  onPress,
  tone,
}: {
  label: string;
  onPress: () => void;
  tone?: "sage" | "lilac" | "on";
}) {
  const t =
    tone === "sage"
      ? styles.chipSage
      : tone === "lilac"
        ? styles.chipLilac
        : tone === "on"
          ? styles.chipOn
          : null;
  const tt =
    tone === "sage"
      ? { color: tc("#4a5c4b") }
      : tone === "lilac"
        ? { color: tc("#6c5c85") }
        : tone === "on"
          ? { color: tc("#fff") }
          : null;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, t, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      <Text style={[styles.chipText, tt]} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

function UndoButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={styles.undo}>Undo</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.15)",
    marginBottom: 12,
  },
  headRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  title: {
    fontFamily: appFonts.serif,
    fontSize: 26,
    lineHeight: 32,
    color: colors.navy,
  },
  subtitle: { fontSize: 14, color: colors.slate500 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 22, lineHeight: 24, color: colors.slate500 },
  viewTabs: {
    marginTop: 12,
    flexDirection: "row",
    padding: 4,
    borderRadius: 22,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  viewTab: {
    flex: 1,
    minHeight: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  viewTabOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  viewTabText: { fontSize: 14, fontWeight: "600", color: colors.slate500 },
  saveError: {
    marginHorizontal: 20,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: "#fbefed",
    borderWidth: 1,
    borderColor: "#f3cfc8",
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
    color: "#8f3b31",
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    backgroundColor: colors.cream,
  },

  previewFrame: {
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#f1efea",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  previewLoading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(241,239,234,0.7)",
  },

  label: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.slate500,
    marginBottom: 6,
  },
  tiny: { fontSize: 12, lineHeight: 17, color: colors.slate400 },
  small: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  muted: { fontSize: 14, lineHeight: 21, color: colors.slate400 },
  error: { fontSize: 13.5, lineHeight: 19, color: "#a14e43" },
  link: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4a5c4b",
    textDecorationLine: "underline",
  },
  tinyLink: {
    fontSize: 12.5,
    color: colors.slate500,
    textDecorationLine: "underline",
  },
  undo: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.slate500,
    textDecorationLine: "underline",
  },

  kinds: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  kind: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  kindOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  kindTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  pair: { flexDirection: "row", gap: 10 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    backgroundColor: colors.field,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  wordsHead: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  textarea: {
    minHeight: 200,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fefcf6",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
    lineHeight: 26,
    color: "#334155",
  },
  coverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flexWrap: "wrap",
  },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    justifyContent: "center",
  },
  chipSage: {
    borderColor: "rgba(122,148,124,0.45)",
    backgroundColor: "#f4f7f4",
  },
  chipLilac: {
    borderStyle: "dashed",
    borderColor: "rgba(154,134,185,0.45)",
    backgroundColor: "#f7f5fa",
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13, color: colors.slate600 },

  helper: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  helpTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  helpTab: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  helpTabOn: {
    backgroundColor: "#fff",
    borderBottomWidth: 2,
    borderBottomColor: colors.sage,
  },
  helpTabText: { fontSize: 13.5, fontWeight: "600", color: colors.slate400 },
  quote: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    backgroundColor: "#fefcf6",
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 22,
    color: "#334155",
  },
  note: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    backgroundColor: "#fefcf6",
    padding: 12,
  },
  noteHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  where: {
    borderRadius: 10,
    backgroundColor: "#eef3ee",
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  whereText: { fontSize: 11, fontWeight: "700", color: "#4a5c4b" },
  addText: { fontSize: 13, fontWeight: "600", color: "#4a5c4b" },
  noteText: { fontSize: 14, lineHeight: 21, color: colors.slate600 },

  btnIcon: { fontSize: 16, color: "#fff", fontWeight: "700" },
  btnSage: {
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnNavy: {
    minHeight: 42,
    borderRadius: 21,
    backgroundColor: colors.navy,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  btnNavyText: { color: "#fff", fontSize: 14.5, fontWeight: "700" },
  btnOutline: {
    minHeight: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: "#fff",
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  btnOutlineText: { color: colors.navy, fontSize: 14.5, fontWeight: "600" },
}));