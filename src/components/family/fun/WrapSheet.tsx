// src/components/family/fun/WrapSheet.tsx
// The monthly family wrap: a story-sized card (top reader, most-loved book, total hours...)
// that you can share to WhatsApp or Instagram, or save to your photos.

import { ImageFormat, makeImageFromView } from "@shopify/react-native-skia";
import { File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Archie from "@/components/archie/Archie";
import Avatar from "@/components/family/Avatar";
import { colors, fonts, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import type { MemberMeta } from "@/lib/family";
import { familyShortName, hoursLabel, loadWrap, stars, type Wrap } from "@/lib/familyFun";
import { Chip, FunButton, MiniCover } from "./ui";

type Toast = (type: "success" | "error", message: string) => void;

export default function WrapSheet({
  open,
  onClose,
  familyName,
  metaFor,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  familyName: string;
  metaFor: (id: string) => MemberMeta;
  showToast: Toast;
}) {
  const { width, height } = useWindowDimensions();
  const today = new Date();
  const months = [
    new Date(today.getFullYear(), today.getMonth() - 1, 1),
    new Date(today.getFullYear(), today.getMonth(), 1),
  ];
  const [which, setWhich] = useState(today.getDate() <= 7 ? 0 : 1);
  const [wrap, setWrap] = useState<Wrap | null | undefined>(undefined);
  const [busy, setBusy] = useState<"" | "share" | "save">("");
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!open) return;
    setWrap(undefined);
    loadWrap(months[which])
      .then(setWrap)
      .catch((e) => {
        setWrap(null);
        showToast("error", (e as Error).message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, which]);

  const cardW = Math.min(width - 48, (height - 260) * (9 / 16), 360);
  const s = cardW / 320; // design is 320 wide
  const monthName = months[which].toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const members = Object.entries(wrap?.per_member ?? {});
  const top = [...members].sort((a, b) => b[1].minutes - a[1].minutes || b[1].pages - a[1].pages)[0];
  const topReader = top && (top[1].minutes || top[1].pages) ? top : null;

  async function exportCard(how: "share" | "save") {
    if (!cardRef.current) return;
    setBusy(how);
    try {
      const image = await makeImageFromView(cardRef as unknown as React.RefObject<number | null>);
      if (!image) throw new Error("no image");
      const file = new File(Paths.cache, `family-wrap-${months[which].toISOString().slice(0, 7)}.png`);
      if (file.exists) file.delete();
      file.create();
      file.write(image.encodeToBytes(ImageFormat.PNG, 100));
      if (how === "share") {
        if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
        await Sharing.shareAsync(file.uri, { mimeType: "image/png", dialogTitle: `${monthName} family wrap`, UTI: "public.png" });
      } else {
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (!perm.granted) {
          showAlert("Photo access is off", "Allow The Archive to add photos in your phone's settings, then try again.");
          return;
        }
        await MediaLibrary.Asset.create(file.uri);
        showToast("success", "Saved to your photos.");
      }
    } catch (e) {
      console.warn("Wrap export failed:", (e as Error).message);
      showToast("error", "The image couldn't be made. Try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={styles.screen}>
        <View style={styles.top}>
          <Text style={styles.heading}>Family wrap</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.monthRow}>
          {months.map((m, i) => (
            <Chip key={i} label={m.toLocaleDateString("en-GB", { month: "long" })} active={which === i} onPress={() => setWhich(i)} />
          ))}
        </View>

        <ScrollView contentContainerStyle={{ alignItems: "center", paddingVertical: 12 }}>
          {wrap === undefined ? (
            <View style={{ height: cardW * (16 / 9), justifyContent: "center" }}>
              <ActivityIndicator color={colors.sage} />
            </View>
          ) : (
            // The card itself (captured as the image)
            <View ref={cardRef} collapsable={false} style={[card.card, { width: cardW, height: cardW * (16 / 9), padding: 22 * s, borderRadius: 26 * s }]}>
              <View style={[card.glow, { width: 260 * s, height: 260 * s, borderRadius: 130 * s, top: -90 * s, right: -90 * s }]} />
              <Text style={[card.eyebrow, { fontSize: 10 * s, letterSpacing: 2.5 * s }]}>{familyShortName(familyName).toUpperCase()}</Text>
              <Text style={[card.month, { fontSize: 30 * s, lineHeight: 36 * s }]}>{monthName}</Text>
              <Text style={[card.wrapWord, { fontSize: 13 * s }]}>the family wrap</Text>

              <View style={{ alignItems: "center", marginTop: 14 * s }}>
                <Archie mood={wrap?.minutes || wrap?.books ? "ecstatic" : "sad"} size={70 * s} still />
                <Text style={[card.big, { fontSize: 46 * s, lineHeight: 54 * s }]}>{hoursLabel(wrap?.minutes ?? 0)}</Text>
                <Text style={[card.bigLabel, { fontSize: 12 * s }]}>read together</Text>
              </View>

              <View style={[card.statRow, { marginTop: 14 * s, gap: 8 * s }]}>
                {[
                  [String(wrap?.books ?? 0), (wrap?.books ?? 0) === 1 ? "book finished" : "books finished"],
                  [(wrap?.pages ?? 0).toLocaleString(), "pages"],
                  [String(wrap?.days ?? 0), "reading days"],
                ].map(([v, l]) => (
                  <View key={l} style={[card.stat, { paddingVertical: 10 * s, borderRadius: 14 * s }]}>
                    <Text style={[card.statValue, { fontSize: 20 * s }]}>{v}</Text>
                    <Text style={[card.statLabel, { fontSize: 9.5 * s }]}>{l}</Text>
                  </View>
                ))}
              </View>

              {topReader && (
                <View style={[card.row, { marginTop: 12 * s, padding: 10 * s, borderRadius: 14 * s, gap: 10 * s }]}>
                  <Avatar name={metaFor(topReader[0]).name} color={metaFor(topReader[0]).color} imageUrl={metaFor(topReader[0]).avatarUrl} size="md" />
                  <View style={{ flex: 1 }}>
                    <Text style={[card.rowLabel, { fontSize: 9 * s }]}>TOP READER</Text>
                    <Text style={[card.rowValue, { fontSize: 15 * s }]} numberOfLines={1}>
                      {metaFor(topReader[0]).name.replace(/^@/, "")}
                    </Text>
                    <Text style={[card.rowSub, { fontSize: 11 * s }]}>
                      {topReader[1].minutes ? hoursLabel(topReader[1].minutes) : `${topReader[1].pages} pages`}
                    </Text>
                  </View>
                </View>
              )}

              {wrap?.loved && (
                <View style={[card.row, { marginTop: 8 * s, padding: 10 * s, borderRadius: 14 * s, gap: 10 * s }]}>
                  <MiniCover book={wrap.loved} width={36 * s} />
                  <View style={{ flex: 1 }}>
                    <Text style={[card.rowLabel, { fontSize: 9 * s }]}>MOST-LOVED BOOK</Text>
                    <Text style={[card.rowValue, { fontSize: 15 * s }]} numberOfLines={1}>
                      {wrap.loved.title}
                    </Text>
                    <Text style={[card.rowSub, { fontSize: 11 * s, color: colors.goldLight }]}>{stars(wrap.loved.rating)}</Text>
                  </View>
                </View>
              )}

              {!wrap?.minutes && !wrap?.books && (
                <Text style={[card.quiet, { fontSize: 13 * s, marginTop: 14 * s }]}>
                  A quiet month on the shelves. Next month&apos;s wrap starts now!
                </Text>
              )}

              <Text style={[card.footer, { fontSize: 11 * s, bottom: 16 * s }]}>
                {wrap?.busiest_day
                  ? `Busiest day: ${new Date(`${wrap.busiest_day}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · `
                  : ""}
                The Archive
              </Text>
            </View>
          )}
        </ScrollView>

        {Platform.OS !== "web" && (
          <View style={styles.actions}>
            <FunButton label="Share" kind="gold" style={{ flex: 1 }} busy={busy === "share"} disabled={!wrap} onPress={() => exportCard("share")} />
            <FunButton label="Save image" kind="outline" style={{ flex: 1 }} busy={busy === "save"} disabled={!wrap} onPress={() => exportCard("save")} />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 8 },
  heading: { fontFamily: fonts.serif, fontSize: 24, color: colors.navy },
  close: { fontSize: 20, color: colors.slate500 },
  monthRow: { flexDirection: "row", gap: 8, paddingHorizontal: 20, marginTop: 10 },
  actions: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingBottom: 12 },
}));

// The card keeps the same colours in dark mode (it's an image), so it uses a plain style sheet
const card = StyleSheet.create({
  card: { backgroundColor: "#0f172a", overflow: "hidden" },
  glow: { position: "absolute", backgroundColor: "rgba(198,154,61,0.13)" },
  eyebrow: { fontWeight: "700", color: "#93ad95" },
  month: { marginTop: 4, fontFamily: fonts.serif, color: "#fdfaf3" },
  wrapWord: { fontFamily: fonts.serifItalic, color: "#e8c873" },
  big: { marginTop: 4, fontFamily: fonts.serif, color: "#fdfaf3" },
  bigLabel: { color: "rgba(253,250,243,0.7)", fontWeight: "600" },
  statRow: { flexDirection: "row" },
  stat: { flex: 1, alignItems: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  statValue: { fontFamily: fonts.serif, color: "#fdfaf3" },
  statLabel: { marginTop: 2, color: "rgba(253,250,243,0.7)", textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  rowLabel: { fontWeight: "800", letterSpacing: 1.2, color: "#93ad95" },
  rowValue: { marginTop: 1, fontFamily: fonts.serif, color: "#fdfaf3" },
  rowSub: { color: "rgba(253,250,243,0.75)" },
  quiet: { color: "rgba(253,250,243,0.8)", textAlign: "center" },
  footer: { position: "absolute", left: 0, right: 0, textAlign: "center", color: "rgba(253,250,243,0.55)" },
});