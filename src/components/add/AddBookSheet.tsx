// src/components/add/AddBookSheet.tsx
// "Add a book", like the website: find it by ISBN (typed or scanned from the barcode),
// then add your own cover photo, its status and where you bought it.
//
// Open it from anywhere with useAddBook().open("scan" | "type"). The provider lives in app/_layout.tsx.

import FormatPicker from "@/components/book/FormatPicker";
import type { BookFormat } from "@/lib/bookFormat";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import BookCover from "@/components/library/BookCover";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  ADD_STATUS_OPTIONS,
  LookupError,
  MAX_COVER_BYTES,
  SaveError,
  addBookToLibrary,
  cleanIsbn,
  findDuplicate,
  lookupIsbn,
  manualResult,
  publishedYear,
  searchCatalogue,
  type BookResult,
  type LookupFailure,
} from "@/lib/addBook";
import { showAlert } from "@/lib/dialog";
import { STATUS_META, emitLibraryChange, type BookStatus } from "@/lib/library";
import { savePending } from "@/lib/pendingBooks";
import { supabase } from "@/lib/supabase";
import BarcodeScanner from "./BarcodeScanner";
import PendingBooksRunner from "./PendingBooksRunner";

export type EntryMode = "type" | "scan" | "title";
type Step = "find" | "details" | "done" | "saved";
type FindError = {
  kind: LookupFailure;
  message: string;
  from: "isbn" | "title";
} | null;
type Photo = { uri: string; mimeType?: string | null };

// ============================================================
// Context: open the sheet from any screen
// ============================================================

const AddBookContext = createContext<{ open: (mode?: EntryMode) => void }>({
  open: () => {},
});
export const useAddBook = () => useContext(AddBookContext);

export function AddBookProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<EntryMode>("scan");
  const [session, setSession] = useState(0); // fresh form each time it opens

  const open = useCallback((m: EntryMode = "scan") => {
    setMode(m);
    setSession((s) => s + 1);
    setVisible(true);
  }, []);
  const value = useMemo(() => ({ open }), [open]);

  return (
    <AddBookContext.Provider value={value}>
      {children}
      <AddBookSheet
        key={session}
        visible={visible}
        initialMode={mode}
        onClose={() => setVisible(false)}
      />
      <PendingBooksRunner />
    </AddBookContext.Provider>
  );
}

// ============================================================
// Sheet
// ============================================================

function AddBookSheet({
  visible,
  initialMode,
  onClose,
}: {
  visible: boolean;
  initialMode: EntryMode;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("find");
  const [mode, setMode] = useState<EntryMode>(initialMode);

  // Find
  const [isbn, setIsbn] = useState("");
  const [searching, setSearching] = useState(false);
  const [findError, setFindError] = useState<FindError>(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<BookResult[] | null>(null);
  // An ISBN no catalogue had: kept, so a book found by title is saved with YOUR edition's ISBN
  const [missingIsbn, setMissingIsbn] = useState<string | null>(null);
  const [borrowed, setBorrowed] = useState(false); // details borrowed from another edition

  // Details
  const [result, setResult] = useState<BookResult | null>(null);
  const [duplicate, setDuplicate] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [status, setStatus] = useState<BookStatus>("want_to_read");
  const [boughtFrom, setBoughtFrom] = useState("");
  const [format, setFormat] = useState<BookFormat | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{
    message: string;
    offline: boolean;
  } | null>(null);
  const [savedFor, setSavedFor] = useState<{
    label: string;
    status: BookStatus;
  } | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  async function userId() {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  }

  // ---------- Find ----------
  async function choose(picked: BookResult, fromTitleSearch = false) {
    let found = picked;
    // Your copy's ISBN wasn't in the catalogues: keep it, and take the title, author and
    // cover from the edition you picked (often the same book, just another printing)
    const yours =
      fromTitleSearch && missingIsbn ? cleanIsbn(missingIsbn) : null;
    const ownIsbnDiffers =
      !!yours && yours !== picked.isbn13 && yours !== picked.isbn10;
    if (yours && ownIsbnDiffers) {
      // The publisher belongs to the other printing, so it's left out; pages stay editable below
      found = {
        ...picked,
        isbn13: yours.length === 13 ? yours : null,
        isbn10: yours.length === 10 ? yours : null,
        openLibraryId: null,
        publisher: null,
      };
    }
    setBorrowed(ownIsbnDiffers);
    const uid = await userId();
    setDuplicate(
      uid ? await findDuplicate(uid, found).catch(() => null) : null,
    );
    setResult(found);
    setStep("details");
  }

  async function search(value: string) {
    if (searching) return;
    setFindError(null);
    setSearching(true);
    try {
      await choose(await lookupIsbn(value));
      setMissingIsbn(null);
    } catch (err) {
      if (err instanceof LookupError && err.kind !== "invalid")
        setMissingIsbn(value);
      setFindError(
        err instanceof LookupError
          ? { kind: err.kind, message: err.message, from: "isbn" }
          : {
              kind: "unreachable",
              message:
                "Something went wrong while looking that up. Try again, or save it for later.",
              from: "isbn",
            },
      );
    } finally {
      setSearching(false);
    }
  }

  async function searchTitle(value: string) {
    if (searching) return;
    setFindError(null);
    setMatches(null);
    setSearching(true);
    try {
      setMatches(await searchCatalogue(value));
    } catch (err) {
      setFindError(
        err instanceof LookupError
          ? { kind: err.kind, message: err.message, from: "title" }
          : {
              kind: "unreachable",
              message: "The search didn't go through. Try again.",
              from: "title",
            },
      );
    } finally {
      setSearching(false);
    }
  }

  function switchMode(next: EntryMode) {
    setMode(next);
    setFindError(null);
  }

  // No catalogue has it: fill the details in yourself
  function addByHand() {
    setDuplicate(null);
    setResult({
      ...manualResult(isbn),
      title: mode === "title" ? query.trim() : "",
    });
    setStep("details");
  }

  // The catalogues are down: keep the ISBN and keep trying in the background
  async function saveIsbnForLater() {
    const uid = await userId();
    if (!uid) return;
    savePending(uid, { isbn });
    setSavedFor({ label: `ISBN ${cleanIsbn(isbn)}`, status: "want_to_read" });
    setStep("saved");
  }

  function scanned(code: string) {
    setIsbn(code);
    search(code);
  }

  function updateResult(patch: Partial<BookResult>) {
    setResult((r) => (r ? { ...r, ...patch } : r));
  }

  // ---------- Cover photo ----------
  async function pickPhoto(source: "camera" | "library") {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(
        source === "camera" ? "Camera access is off" : "Photo access is off",
        "You can turn it on for The Archive in your phone's settings.",
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [2, 3],
      quality: 0.85,
    };
    const picked =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    if (asset.fileSize && asset.fileSize > MAX_COVER_BYTES) {
      showAlert("That image is too big", "Choose one under 5 MB.");
      return;
    }
    setPhoto({ uri: asset.uri, mimeType: asset.mimeType });
  }

  // ---------- Save ----------
  async function save() {
    if (!result || saving) return;
    setSaveError(null);
    if (!result.title?.trim()) {
      setSaveError({
        message: "Give the book a title before adding it.",
        offline: false,
      });
      return;
    }
    const uid = await userId();
    if (!uid) {
      setSaveError({
        message: "Sign in to add books to your library.",
        offline: false,
      });
      return;
    }
    setSaving(true);
    try {
      const id = await addBookToLibrary({
        userId: uid,
        result,
        status,
        boughtFrom,
        format,
        photo,
      });
      setAddedId(id);
      setStep("done");
      emitLibraryChange();
    } catch (err) {
      setSaveError({
        message: (err as Error).message,
        offline: err instanceof SaveError && err.offline,
      });
    } finally {
      setSaving(false);
    }
  }

  // Found but couldn't be saved (no signal): keep the details and save it when you're back online
  async function saveBookForLater() {
    const uid = await userId();
    if (!uid || !result) return;
    savePending(uid, { result, status, boughtFrom, format });
    setSavedFor({ label: result.title || "Your book", status });
    setStep("saved");
  }

  function startOver(nextMode: EntryMode = mode) {
    setStep("find");
    setMode(nextMode);
    setIsbn("");
    setResult(null);
    setDuplicate(null);
    setPhoto(null);
    setStatus("want_to_read");
    setBoughtFrom("");
    setFormat(null);
    setFindError(null);
    setSaveError(null);
    setAddedId(null);
    setSavedFor(null);
    setMatches(null);
    setMissingIsbn(null);
    setBorrowed(false);
  }

  function openBook(id: string) {
    onClose();
    setTimeout(
      () => router.push({ pathname: "/book/[id]", params: { id } }),
      350,
    );
  }

  // Closing halfway through the details asks first, so a photo or note isn't lost by accident
  function requestClose() {
    if (
      step === "details" &&
      (photo || boughtFrom.trim() || format) &&
      !saving
    ) {
      showAlert(
        "Discard this book?",
        "It hasn't been added to your library yet.",
        [
          { text: "Keep editing", style: "cancel" },
          { text: "Discard", style: "destructive", onPress: onClose },
        ],
      );
      return;
    }
    if (!saving) onClose();
  }

  const subtitle =
    step === "find"
      ? "Scan the barcode, type the ISBN, or search by title."
      : step === "details"
        ? result?.manual
          ? "Fill in what you know. You can change it later."
          : "Add your own cover photo and a few details."
        : step === "saved"
          ? "We'll add it as soon as we can."
          : "It's on your shelves now.";
  const coverSources = photo
    ? [photo.uri]
    : result?.coverUrl
      ? [result.coverUrl]
      : [];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={requestClose}
      statusBarTranslucent={Platform.OS === "android"}
    >
      <SafeAreaView
        style={styles.screen}
        edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}
      >
        {/* ---------- Header ---------- */}
        <View style={styles.header}>
          {Platform.OS === "ios" && <View style={styles.grabber} />}
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {step === "done"
                  ? "Added"
                  : step === "saved"
                    ? "Saved for later"
                    : "Add a book"}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            <Pressable
              onPress={requestClose}
              hitSlop={10}
              style={styles.close}
              accessibilityLabel="Close"
              accessibilityRole="button"
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          {(step === "find" || step === "details") && (
            <View style={styles.steps}>
              {(["find", "details"] as const).map((s, i) => {
                const on = step === s;
                const past = step === "details" && s === "find";
                return (
                  <View key={s} style={styles.stepItem}>
                    <View
                      style={[
                        styles.stepDot,
                        (on || past) && {
                          backgroundColor: bg(past ? colors.sage : colors.navy),
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepNum,
                          (on || past) && { color: tc("#fff") },
                        ]}
                        maxFontSizeMultiplier={1}
                      >
                        {past ? "✓" : i + 1}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.stepLabel,
                        on && { color: tc(colors.navy), fontWeight: "700" },
                      ]}
                    >
                      {s === "find" ? "Find" : "Details"}
                    </Text>
                    {i === 0 && (
                      <View
                        style={[
                          styles.stepBar,
                          past && { backgroundColor: bg(colors.sage) },
                        ]}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}
        >
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {/* ================= Find ================= */}
            {step === "find" && (
              <Animated.View
                entering={FadeIn.duration(200)}
                style={{ gap: 16 }}
              >
                <View
                  style={styles.segment}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="How to find the book"
                >
                  {(["scan", "type", "title"] as const).map((m) => {
                    const on = mode === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => switchMode(m)}
                        style={[styles.segBtn, on && styles.segOn]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                      >
                        {m === "type" ? (
                          <KeyGlyph
                            color={tc(on ? colors.navy : colors.slate500)}
                          />
                        ) : m === "scan" ? (
                          <BarcodeGlyph
                            color={tc(on ? colors.navy : colors.slate500)}
                          />
                        ) : (
                          <SearchGlyph
                            color={tc(on ? colors.navy : colors.slate500)}
                          />
                        )}
                        <Text
                          style={[styles.segText, on && styles.segTextOn]}
                          numberOfLines={1}
                          maxFontSizeMultiplier={1.2}
                        >
                          {m === "type"
                            ? "ISBN"
                            : m === "scan"
                              ? "Scan"
                              : "Title"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {mode === "type" ? (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.label}>ISBN</Text>
                    <TextInput
                      ref={inputRef}
                      value={isbn}
                      onChangeText={(v) => {
                        setIsbn(v.replace(/[^\dxX\-\s]/g, ""));
                        setFindError(null);
                      }}
                      placeholder="9781399713795"
                      placeholderTextColor={tc(colors.slate400)}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      autoFocus
                      maxLength={17}
                      keyboardType={
                        Platform.OS === "android"
                          ? "visible-password"
                          : "numbers-and-punctuation"
                      }
                      returnKeyType="search"
                      onSubmitEditing={() => search(isbn)}
                      style={styles.isbnInput}
                      accessibilityLabel="ISBN"
                      maxFontSizeMultiplier={1.3}
                    />
                    <Text style={styles.hint}>
                      It&apos;s printed above the barcode or on the copyright
                      page. Dashes are fine.
                    </Text>
                    <Pressable
                      onPress={() => search(isbn)}
                      disabled={searching || !cleanIsbn(isbn)}
                      style={({ pressed }) => [
                        styles.btnDark,
                        (searching || !cleanIsbn(isbn)) && { opacity: 0.45 },
                        pressed && { opacity: 0.8 },
                      ]}
                      accessibilityRole="button"
                    >
                      {searching && (
                        <ActivityIndicator
                          size="small"
                          color={tc(colors.cream)}
                        />
                      )}
                      <Text style={styles.btnDarkText}>
                        {searching ? "Searching" : "Find book"}
                      </Text>
                    </Pressable>
                  </View>
                ) : mode === "scan" ? (
                  <BarcodeScanner
                    onScanned={scanned}
                    busy={searching}
                    onTypeInstead={() => switchMode("type")}
                  />
                ) : (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.label}>Title or author</Text>
                    <View style={styles.searchRow}>
                      <TextInput
                        value={query}
                        onChangeText={(v) => {
                          setQuery(v);
                          setFindError(null);
                        }}
                        placeholder="Project Hail Mary, or Andy Weir"
                        placeholderTextColor={tc(colors.slate400)}
                        autoCorrect={false}
                        autoFocus
                        returnKeyType="search"
                        onSubmitEditing={() => searchTitle(query)}
                        style={[styles.input, { flex: 1 }]}
                        accessibilityLabel="Title or author"
                        maxFontSizeMultiplier={1.3}
                      />
                      <Pressable
                        onPress={() => searchTitle(query)}
                        disabled={searching || query.trim().length < 2}
                        style={({ pressed }) => [
                          styles.searchBtn,
                          (searching || query.trim().length < 2) && {
                            opacity: 0.45,
                          },
                          pressed && { opacity: 0.8 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Search"
                      >
                        {searching ? (
                          <ActivityIndicator
                            size="small"
                            color={tc(colors.cream)}
                          />
                        ) : (
                          <SearchGlyph color={tc(colors.cream)} />
                        )}
                      </Pressable>
                    </View>
                    <Text style={styles.hint}>
                      Both work, and so do a few words of each. Pick your
                      edition from the list.
                    </Text>
                    {missingIsbn && (
                      <View style={styles.keepIsbn}>
                        <Text style={styles.keepIsbnText}>
                          Pick the matching book and we&apos;ll save it with
                          your ISBN{" "}
                          <Text style={{ fontWeight: "700" }}>
                            {cleanIsbn(missingIsbn)}
                          </Text>
                          , even if the catalogue lists a different edition.
                        </Text>
                        <Pressable
                          onPress={() => setMissingIsbn(null)}
                          hitSlop={8}
                        >
                          <Text style={[styles.link, { fontSize: 12.5 }]}>
                            Don&apos;t keep it
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    {matches && matches.length > 0 && (
                      <View style={{ gap: 8, marginTop: 6 }}>
                        <Text style={styles.matchesHead}>
                          {matches.length}{" "}
                          {matches.length === 1 ? "match" : "matches"}
                        </Text>
                        {matches.map((m, i) => (
                          <Pressable
                            key={`${m.openLibraryId ?? m.title}-${i}`}
                            onPress={() => choose(m, true)}
                            style={({ pressed }) => [
                              styles.match,
                              pressed && { opacity: 0.75 },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`${m.title}${m.author ? ` by ${m.author}` : ""}`}
                          >
                            <View style={styles.matchCover}>
                              <BookCover
                                sources={m.coverUrl ? [m.coverUrl] : []}
                                title={m.title ?? ""}
                                author={null}
                                tiny
                              />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.matchTitle} numberOfLines={2}>
                                {m.title}
                              </Text>
                              {!!m.author && (
                                <Text
                                  style={styles.matchMeta}
                                  numberOfLines={1}
                                >
                                  {m.author}
                                </Text>
                              )}
                              <Text style={styles.matchMeta} numberOfLines={1}>
                                {[
                                  publishedYear(m.publishedDate),
                                  m.pages ? `${m.pages} pages` : null,
                                  m.isbn13 || m.isbn10 ? null : "No ISBN",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </Text>
                            </View>
                            <Text style={styles.chev}>›</Text>
                          </Pressable>
                        ))}
                        <Pressable
                          onPress={addByHand}
                          hitSlop={8}
                          style={{ alignSelf: "center", marginTop: 8 }}
                        >
                          <Text style={styles.link}>
                            Not in the list? Add it by hand
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                )}

                {findError && (
                  <View
                    style={[
                      styles.errorBox,
                      findError.kind === "unreachable" && styles.offlineBox,
                    ]}
                    accessibilityLiveRegion="polite"
                  >
                    <Text
                      style={[
                        styles.errorText,
                        findError.kind === "unreachable" && {
                          color: tc("#8a6a22"),
                        },
                      ]}
                    >
                      {findError.message}
                    </Text>

                    {/* The catalogues didn't answer */}
                    {findError.kind === "unreachable" && (
                      <>
                        <View style={styles.actions}>
                          <Pressable
                            onPress={() =>
                              findError.from === "isbn"
                                ? search(isbn)
                                : searchTitle(query)
                            }
                            style={({ pressed }) => [
                              styles.btnSmall,
                              styles.btnSmallDark,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <Text style={styles.btnSmallDarkText}>
                              Try again
                            </Text>
                          </Pressable>
                          {findError.from === "isbn" && (
                            <Pressable
                              onPress={saveIsbnForLater}
                              style={({ pressed }) => [
                                styles.btnSmall,
                                styles.btnSmallOutline,
                                pressed && { opacity: 0.8 },
                              ]}
                            >
                              <Text style={styles.btnSmallOutlineText}>
                                Save for later
                              </Text>
                            </Pressable>
                          )}
                        </View>
                        {findError.from === "isbn" && (
                          <Text style={[styles.hint, { color: tc("#8a6a22") }]}>
                            Save it and we&apos;ll keep trying every few
                            minutes, then add it to Want to read once it&apos;s
                            found.
                          </Text>
                        )}
                      </>
                    )}

                    {/* The catalogues answered, but don't have it */}
                    {findError.kind === "not_found" && (
                      <View style={styles.actions}>
                        {findError.from === "isbn" && (
                          <Pressable
                            onPress={() => switchMode("title")}
                            style={({ pressed }) => [
                              styles.btnSmall,
                              styles.btnSmallDark,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <Text style={styles.btnSmallDarkText}>
                              Search by title
                            </Text>
                          </Pressable>
                        )}
                        <Pressable
                          onPress={addByHand}
                          style={({ pressed }) => [
                            styles.btnSmall,
                            styles.btnSmallOutline,
                            pressed && { opacity: 0.8 },
                          ]}
                        >
                          <Text style={styles.btnSmallOutlineText}>
                            Add it by hand
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    {findError.kind === "invalid" && mode === "scan" && (
                      <Pressable onPress={() => switchMode("type")} hitSlop={8}>
                        <Text style={styles.errorLink}>
                          Type the ISBN instead
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </Animated.View>
            )}

            {/* ================= Details ================= */}
            {step === "details" && result && (
              <Animated.View
                entering={FadeInDown.duration(260)}
                style={{ gap: 20 }}
              >
                {/* Added by hand: the basics, typed in */}
                {result.manual && (
                  <View style={{ gap: 12 }}>
                    <View>
                      <Text style={[styles.label, { marginBottom: 6 }]}>
                        Title
                      </Text>
                      <TextInput
                        value={result.title ?? ""}
                        onChangeText={(v) => updateResult({ title: v })}
                        placeholder="The book's title"
                        placeholderTextColor={tc(colors.slate400)}
                        style={styles.input}
                        maxLength={200}
                        autoFocus={!result.title}
                        maxFontSizeMultiplier={1.3}
                      />
                    </View>
                    <View>
                      <Text style={[styles.label, { marginBottom: 6 }]}>
                        Author
                      </Text>
                      <TextInput
                        value={result.author ?? ""}
                        onChangeText={(v) => updateResult({ author: v })}
                        placeholder="Who wrote it"
                        placeholderTextColor={tc(colors.slate400)}
                        style={styles.input}
                        maxLength={200}
                        maxFontSizeMultiplier={1.3}
                      />
                    </View>
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.label, { marginBottom: 6 }]}>
                          Pages
                        </Text>
                        <TextInput
                          value={result.pages ? String(result.pages) : ""}
                          onChangeText={(v) =>
                            updateResult({
                              pages: v.replace(/\D/g, "")
                                ? Math.min(100000, Number(v.replace(/\D/g, "")))
                                : null,
                            })
                          }
                          placeholder="320"
                          placeholderTextColor={tc(colors.slate400)}
                          keyboardType="number-pad"
                          style={styles.input}
                          maxLength={6}
                          maxFontSizeMultiplier={1.3}
                        />
                      </View>
                      <View style={{ flex: 1.4 }}>
                        <Text style={[styles.label, { marginBottom: 6 }]}>
                          ISBN
                        </Text>
                        <Text
                          style={[styles.input, styles.readonly]}
                          numberOfLines={1}
                        >
                          {result.isbn13 ?? result.isbn10 ?? "None"}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.hint}>
                      A photo of the cover below makes it easy to spot on your
                      shelf.
                    </Text>
                  </View>
                )}

                {/* The book */}
                {!result.manual && (
                  <View style={styles.resultCard}>
                    <View style={styles.resultCover}>
                      <BookCover
                        sources={coverSources}
                        title={result.title ?? "Untitled"}
                        author={result.author}
                        compact
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.resultTitle} numberOfLines={3}>
                        {result.title ?? "Untitled"}
                      </Text>
                      {!!result.author && (
                        <Text style={styles.resultAuthor} numberOfLines={2}>
                          {result.author}
                        </Text>
                      )}
                      <Text style={styles.resultMeta} numberOfLines={2}>
                        {[
                          result.publisher,
                          publishedYear(result.publishedDate),
                          result.pages ? `${result.pages} pages` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                      <Text style={styles.resultIsbn}>
                        {result.isbn13 || result.isbn10
                          ? `ISBN ${result.isbn13 ?? result.isbn10}`
                          : "No ISBN listed"}
                      </Text>
                    </View>
                  </View>
                )}
                {borrowed && (
                  <View style={styles.keepIsbn}>
                    <Text style={styles.keepIsbnText}>
                      Saved with your ISBN. The title, author and cover come
                      from a matching edition in the catalogue. Check the page
                      count against your copy, as editions differ.
                    </Text>
                    <View style={styles.pagesRow}>
                      <Text style={styles.pagesLabel}>Pages in your copy</Text>
                      <TextInput
                        value={result.pages ? String(result.pages) : ""}
                        onChangeText={(v) =>
                          updateResult({
                            pages: v.replace(/\D/g, "")
                              ? Math.min(100000, Number(v.replace(/\D/g, "")))
                              : null,
                          })
                        }
                        placeholder="368"
                        placeholderTextColor={tc(colors.slate400)}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={styles.pagesInput}
                        accessibilityLabel="Pages in your copy"
                        maxFontSizeMultiplier={1.3}
                      />
                    </View>
                  </View>
                )}
                <Pressable
                  onPress={() => startOver()}
                  hitSlop={8}
                  style={{ alignSelf: "flex-start", marginTop: -10 }}
                >
                  <Text style={styles.link}>
                    {result.manual
                      ? "Search the catalogue again"
                      : "Not the right book? Search again"}
                  </Text>
                </Pressable>

                {duplicate && (
                  <View style={styles.dupe}>
                    <Text style={styles.dupeText}>
                      <Text style={{ fontWeight: "700" }}>
                        Already on your shelves.
                      </Text>{" "}
                      You can still add another copy.
                    </Text>
                    <Pressable
                      onPress={() => openBook(duplicate.id)}
                      hitSlop={8}
                    >
                      <Text style={[styles.link, { color: tc("#8a6a22") }]}>
                        Open the one you have
                      </Text>
                    </Pressable>
                  </View>
                )}

                {/* Cover photo */}
                <View>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Cover photo</Text>
                    <Text style={styles.optional}>Optional</Text>
                  </View>
                  {photo ? (
                    <View style={styles.photoRow}>
                      <Image
                        source={photo.uri}
                        style={styles.photoThumb}
                        contentFit="cover"
                      />
                      <View style={{ flex: 1, gap: 8 }}>
                        <Text style={styles.photoTitle}>Your photo</Text>
                        <Text style={styles.hint}>
                          Replaces the catalogue cover on your shelf.
                        </Text>
                        <View style={{ flexDirection: "row", gap: 16 }}>
                          <Pressable
                            onPress={() => pickPhoto("library")}
                            hitSlop={6}
                          >
                            <Text style={styles.link}>Change</Text>
                          </Pressable>
                          <Pressable onPress={() => setPhoto(null)} hitSlop={6}>
                            <Text
                              style={[styles.link, { color: tc("#a14e43") }]}
                            >
                              Remove
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.photoEmpty}>
                      <Text style={styles.hint}>
                        Upload a photo of your copy. JPG, PNG or WebP, up to 5
                        MB. Replaces the catalogue cover on your shelf.
                      </Text>
                      <View
                        style={{ flexDirection: "row", gap: 10, marginTop: 12 }}
                      >
                        <Pressable
                          onPress={() => pickPhoto("camera")}
                          style={({ pressed }) => [
                            styles.btnOutline,
                            { flex: 1 },
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <Text style={styles.btnOutlineText}>Take photo</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => pickPhoto("library")}
                          style={({ pressed }) => [
                            styles.btnOutline,
                            { flex: 1 },
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <Text style={styles.btnOutlineText}>
                            Choose photo
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>

                {/* Status */}
                <View>
                  <Text style={[styles.label, { marginBottom: 8 }]}>
                    Reading status
                  </Text>
                  <View
                    style={{ flexDirection: "row", gap: 8 }}
                    accessibilityRole="radiogroup"
                  >
                    {ADD_STATUS_OPTIONS.map((o) => {
                      const on = status === o.value;
                      return (
                        <Pressable
                          key={o.value}
                          onPress={() => setStatus(o.value)}
                          style={[styles.statusCard, on && styles.statusOn]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                        >
                          <Text
                            style={[
                              styles.statusLabel,
                              on && { color: tc(colors.cream) },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            maxFontSizeMultiplier={1.2}
                          >
                            {o.label}
                          </Text>
                          <Text
                            style={[
                              styles.statusHint,
                              on && { color: tc("rgba(253,250,243,0.7)") },
                            ]}
                            numberOfLines={2}
                            maxFontSizeMultiplier={1.2}
                          >
                            {o.hint}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* How you have it, and where from */}
                <FormatPicker
                  format={format}
                  onFormat={setFormat}
                  from={boughtFrom}
                  onFrom={setBoughtFrom}
                />

                {saveError && (
                  <View
                    style={[
                      styles.errorBox,
                      saveError.offline && styles.offlineBox,
                    ]}
                  >
                    <Text
                      style={[
                        styles.errorText,
                        saveError.offline && { color: tc("#8a6a22") },
                      ]}
                    >
                      {saveError.message}
                    </Text>
                    {saveError.offline && (
                      <>
                        <View style={styles.actions}>
                          <Pressable
                            onPress={save}
                            style={({ pressed }) => [
                              styles.btnSmall,
                              styles.btnSmallDark,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <Text style={styles.btnSmallDarkText}>
                              Try again
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={saveBookForLater}
                            style={({ pressed }) => [
                              styles.btnSmall,
                              styles.btnSmallOutline,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <Text style={styles.btnSmallOutlineText}>
                              Save for later
                            </Text>
                          </Pressable>
                        </View>
                        {photo && (
                          <Text style={[styles.hint, { color: tc("#8a6a22") }]}>
                            Your cover photo can&apos;t wait offline. Add it
                            from the book&apos;s page once it&apos;s saved.
                          </Text>
                        )}
                      </>
                    )}
                  </View>
                )}
              </Animated.View>
            )}

            {/* ================= Saved for later ================= */}
            {step === "saved" && savedFor && (
              <Animated.View
                entering={FadeInDown.duration(300)}
                style={styles.done}
              >
                <View style={styles.clock}>
                  <ClockGlyph />
                </View>
                <Text style={styles.doneTitle}>{savedFor.label}</Text>
                <Text
                  style={[
                    styles.subtitle,
                    { textAlign: "center", maxWidth: 320 },
                  ]}
                >
                  It&apos;s saved on this phone. We&apos;ll try again every few
                  minutes, and as soon as it works it goes onto your{" "}
                  {STATUS_META[savedFor.status].label} shelf.
                </Text>
                <Text
                  style={[
                    styles.hint,
                    { textAlign: "center", marginTop: 10, maxWidth: 320 },
                  ]}
                >
                  You&apos;ll see it under &quot;Waiting to be added&quot; on
                  your library page, where you can retry or remove it.
                </Text>
                <View style={{ width: "100%", gap: 10, marginTop: 24 }}>
                  <Pressable
                    onPress={() => startOver("scan")}
                    style={({ pressed }) => [
                      styles.btnSage,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={styles.btnDarkText}>Add another book</Text>
                  </Pressable>
                  <Pressable
                    onPress={onClose}
                    style={({ pressed }) => [
                      styles.btnOutline,
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Text style={styles.btnOutlineText}>Done</Text>
                  </Pressable>
                </View>
              </Animated.View>
            )}

            {/* ================= Done ================= */}
            {step === "done" && result && (
              <Animated.View
                entering={FadeInDown.duration(300)}
                style={styles.done}
              >
                <View style={styles.doneCover}>
                  <BookCover
                    sources={coverSources}
                    title={result.title ?? "Untitled"}
                    author={result.author}
                  />
                </View>
                <View style={styles.doneBadge}>
                  <Text style={{ color: tc("#fff"), fontSize: 15 }}>✓</Text>
                </View>
                <Text style={styles.doneTitle}>{result.title}</Text>
                <Text style={styles.subtitle}>
                  Added to{" "}
                  {ADD_STATUS_OPTIONS.find((o) => o.value === status)?.label ??
                    "your library"}
                  .
                </Text>
                <View style={{ width: "100%", gap: 10, marginTop: 24 }}>
                  <Pressable
                    onPress={() => addedId && openBook(addedId)}
                    style={({ pressed }) => [
                      styles.btnSage,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={styles.btnDarkText}>Open book</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => startOver("scan")}
                    style={({ pressed }) => [
                      styles.btnOutline,
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Text style={styles.btnOutlineText}>Add another book</Text>
                  </Pressable>
                  <Pressable
                    onPress={onClose}
                    hitSlop={8}
                    style={{ alignSelf: "center", marginTop: 6 }}
                  >
                    <Text style={[styles.link, { color: tc(colors.slate500) }]}>
                      Done
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
            )}
          </ScrollView>

          {/* Pinned save button */}
          {step === "details" && (
            <View style={styles.footer}>
              <Pressable
                onPress={save}
                disabled={saving}
                style={({ pressed }) => [
                  styles.btnSage,
                  saving && { opacity: 0.7 },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                {saving && (
                  <ActivityIndicator size="small" color={tc("#fff")} />
                )}
                <Text style={styles.btnDarkText}>
                  {saving
                    ? photo
                      ? "Uploading cover…"
                      : "Adding…"
                    : "Add to my library"}
                </Text>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ============================================================
// Icons
// ============================================================

export function BarcodeGlyph({
  color,
  size = 18,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 8v8M10 8v8M13 8v8M16.5 8v8"
        stroke={tc(color)}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function SearchGlyph({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={6.5} stroke={tc(color)} strokeWidth={1.8} />
      <Path
        d="m20 20-4-4"
        stroke={tc(color)}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function ClockGlyph() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={12}
        cy={12}
        r={8.5}
        stroke={tc("#8a6a22")}
        strokeWidth={1.7}
      />
      <Path
        d="M12 7.5V12l3 2"
        stroke={tc("#8a6a22")}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function KeyGlyph({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 6h16v12H4z"
        stroke={tc(color)}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Circle cx={8} cy={10} r={0.9} fill={tc(color)} />
      <Circle cx={12} cy={10} r={0.9} fill={tc(color)} />
      <Circle cx={16} cy={10} r={0.9} fill={tc(color)} />
      <Path
        d="M8 14.5h8"
        stroke={tc(color)}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ============================================================
// Styles
// ============================================================

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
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
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 35,
    color: colors.navy,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate500,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 22, lineHeight: 24, color: colors.slate500 },
  steps: { marginTop: 14, flexDirection: "row", alignItems: "center" },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(15,23,42,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNum: { fontSize: 12, fontWeight: "700", color: colors.slate500 },
  stepLabel: { fontSize: 13, color: colors.slate500 },
  stepBar: {
    width: 36,
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(15,23,42,0.1)",
    marginHorizontal: 10,
  },

  body: { padding: 20, paddingBottom: 40 },
  segment: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 24,
    backgroundColor: "rgba(15,23,42,0.06)",
  },
  segBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 20,
    paddingHorizontal: 6,
  },
  segOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  segText: { fontSize: 14, color: colors.slate500 },
  segTextOn: { color: colors.navy, fontWeight: "600" },

  label: { fontSize: 13, fontWeight: "600", color: colors.slate600 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 8,
  },
  optional: { fontSize: 12, color: colors.slate400 },
  hint: { fontSize: 12.5, lineHeight: 18, color: colors.slate500 },
  isbnInput: {
    minHeight: 58,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    paddingHorizontal: 18,
    paddingVertical: 12,
    fontSize: 22,
    letterSpacing: 2,
    color: colors.navy,
    includeFontPadding: false,
  },
  input: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },

  btnDark: {
    minHeight: 52,
    paddingVertical: 12,
    borderRadius: 26,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  btnDarkText: { color: colors.cream, fontSize: 15.5, fontWeight: "600" },
  btnSage: {
    minHeight: 52,
    paddingVertical: 12,
    borderRadius: 26,
    backgroundColor: colors.sage,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnOutline: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 24,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { color: colors.navy, fontSize: 14.5, fontWeight: "600" },
  link: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },

  errorBox: {
    borderRadius: 16,
    backgroundColor: "#fbefed",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    padding: 14,
    gap: 8,
  },
  errorText: { fontSize: 14, lineHeight: 20, color: "#a14e43" },
  keepIsbn: {
    borderRadius: 14,
    backgroundColor: colors.sageSoft,
    borderWidth: 1,
    borderColor: "rgba(122,148,124,0.25)",
    padding: 12,
    gap: 6,
  },
  pagesRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 4,
  },
  pagesLabel: { fontSize: 13, fontWeight: "600", color: colors.sageDark },
  pagesInput: {
    width: 96,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(122,148,124,0.35)",
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    color: colors.navy,
    textAlign: "center",
    includeFontPadding: false,
  },
  keepIsbnText: { fontSize: 13, lineHeight: 19, color: colors.sageDark },
  offlineBox: {
    backgroundColor: "#fbf3df",
    borderColor: "rgba(198,154,61,0.3)",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btnSmall: {
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSmallDark: { backgroundColor: colors.navy },
  btnSmallDarkText: { color: colors.cream, fontSize: 14, fontWeight: "600" },
  btnSmallOutline: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.15)",
  },
  btnSmallOutlineText: { color: colors.navy, fontSize: 14, fontWeight: "600" },
  searchRow: { flexDirection: "row", gap: 8 },
  searchBtn: {
    width: 50,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  matchesHead: { fontSize: 12, fontWeight: "600", color: colors.slate500 },
  match: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  matchCover: {
    width: 42,
    aspectRatio: 2 / 3,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  matchTitle: {
    fontFamily: fonts.serif,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.navy,
  },
  matchMeta: { fontSize: 12, lineHeight: 16, color: colors.slate500 },
  chev: { fontSize: 22, color: colors.slate400 },
  readonly: {
    color: colors.slate500,
    backgroundColor: colors.cardSoft,
    textAlignVertical: "center",
  },
  clock: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#fbf3df",
    alignItems: "center",
    justifyContent: "center",
  },
  errorLink: {
    fontSize: 14,
    fontWeight: "600",
    color: "#a14e43",
    textDecorationLine: "underline",
  },

  resultCard: {
    flexDirection: "row",
    gap: 16,
    padding: 14,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  resultCover: {
    width: 92,
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  resultTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    lineHeight: 25,
    color: colors.navy,
  },
  resultAuthor: { marginTop: 4, fontSize: 14.5, color: colors.slate600 },
  resultMeta: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate500,
  },
  resultIsbn: {
    marginTop: 4,
    fontSize: 12,
    color: colors.slate400,
    letterSpacing: 0.4,
  },
  dupe: {
    borderRadius: 16,
    backgroundColor: "#fbf3df",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.25)",
    padding: 14,
    gap: 8,
  },
  dupeText: { fontSize: 14, lineHeight: 20, color: "#8a6a22" },

  photoRow: {
    flexDirection: "row",
    gap: 14,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  photoThumb: {
    width: 64,
    aspectRatio: 2 / 3,
    borderRadius: 8,
    backgroundColor: "#e2e8f0",
  },
  photoTitle: { fontSize: 15, fontWeight: "600", color: colors.navy },
  photoEmpty: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.15)",
    backgroundColor: colors.cardSoft,
  },

  statusCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    justifyContent: "center",
  },
  statusOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  statusLabel: { fontSize: 14, fontWeight: "600", color: colors.navy },
  statusHint: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.slate500,
  },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    backgroundColor: colors.cream,
  },

  done: { alignItems: "center", paddingTop: 10 },
  doneCover: {
    width: 140,
    aspectRatio: 2 / 3,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  doneBadge: {
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.sage,
    borderWidth: 3,
    borderColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  doneTitle: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 29,
    color: colors.navy,
    textAlign: "center",
  },
}));