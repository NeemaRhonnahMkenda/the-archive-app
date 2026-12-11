// src/components/family/InviteCard.tsx
// Invite someone by email, and see who hasn't joined yet.

import { bd, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { formatDate, type FamilyInvite } from "@/lib/family";
import { forwardRef } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

type Props = {
  email: string;
  onChangeEmail: (v: string) => void;
  sending: boolean;
  onSend: () => void;
  invites: FamilyInvite[];
  error?: string;
};

const InviteCard = forwardRef<React.ComponentRef<typeof TextInput>, Props>(
  function InviteCard(
    { email, onChangeEmail, sending, onSend, invites, error },
    ref,
  ) {
    return (
      <View style={styles.card}>
        <Text style={styles.h2} accessibilityRole="header">
          Invite someone
        </Text>
        <Text style={styles.lead}>
          They keep their own library. Their books join these shelves once they
          accept.
        </Text>

        <TextInput
          ref={ref}
          value={email}
          onChangeText={onChangeEmail}
          placeholder="name@example.com"
          placeholderTextColor={tc("#94a3b8")}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={onSend}
          editable={!sending}
          style={[styles.input, !!error && { borderColor: bd("#e8a598") }]}
          accessibilityLabel="Email address to invite"
          maxFontSizeMultiplier={1.3}
        />
        {!!error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <Pressable
          onPress={onSend}
          disabled={sending}
          style={({ pressed }) => [
            styles.btn,
            sending && { opacity: 0.6 },
            pressed && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
        >
          {sending && <ActivityIndicator size="small" color={tc("#fff")} />}
          <Text style={styles.btnText}>
            {sending ? "Sending invitation…" : "Send invitation"}
          </Text>
        </Pressable>

        {invites.length > 0 && (
          <View style={styles.pending}>
            <Text style={styles.pendingTitle}>
              Waiting to join ({invites.length})
            </Text>
            {invites.map((invite) => (
              <View key={invite.id} style={styles.inviteRow}>
                <Text style={styles.inviteEmail} numberOfLines={1}>
                  {invite.invited_email}
                </Text>
                <Text style={styles.expires}>
                  Expires {formatDate(invite.expires_at)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  },
);

export default InviteCard;

const styles = themedStyles(() => ({
  card: { borderRadius: 26, backgroundColor: colors.navy, padding: 20 },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    color: colors.cream,
  },
  lead: { marginTop: 6, fontSize: 14, lineHeight: 21, color: "#cbd5e1" },
  input: {
    marginTop: 16,
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "#1e293b",
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#fff",
    includeFontPadding: false,
  },
  error: { marginTop: 8, fontSize: 13, lineHeight: 18, color: "#f3b4a8" },
  btn: {
    marginTop: 12,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontSize: 15.5, fontWeight: "700" },
  pending: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
    gap: 10,
  },
  pendingTitle: { fontSize: 13.5, color: "#cbd5e1" },
  inviteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  inviteEmail: { flex: 1, fontSize: 14, color: "#f1f5f9" },
  expires: { fontSize: 12, color: colors.lilacMist },
}));