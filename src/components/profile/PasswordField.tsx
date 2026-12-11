// src/components/profile/PasswordField.tsx
// A password box with a Show / Hide button.

import { bd, colors, themedStyles } from "@/constants/archive";
import { forwardRef, useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

type Props = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  invalid?: boolean;
  newPassword?: boolean;
} & Pick<TextInputProps, "returnKeyType" | "onSubmitEditing" | "editable">;

const PasswordField = forwardRef<React.ComponentRef<typeof TextInput>, Props>(
  function PasswordField(
    { label, value, onChangeText, invalid, newPassword, ...rest },
    ref,
  ) {
    const [visible, setVisible] = useState(false);
    return (
      <View>
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.box, invalid && { borderColor: bd("#e0a79d") }]}>
          <TextInput
            ref={ref}
            value={value}
            onChangeText={onChangeText}
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={newPassword ? "new-password" : "current-password"}
            textContentType={newPassword ? "newPassword" : "password"}
            passwordRules={
              newPassword
                ? "minlength: 8; required: lower; required: digit;"
                : undefined
            }
            style={styles.input}
            accessibilityLabel={label}
            maxFontSizeMultiplier={1.3}
            {...rest}
          />
          <Pressable
            onPress={() => setVisible((v) => !v)}
            hitSlop={6}
            style={styles.toggle}
            accessibilityRole="button"
            accessibilityLabel={
              visible
                ? `Hide ${label.toLowerCase()}`
                : `Show ${label.toLowerCase()}`
            }
          >
            <Text style={styles.toggleText}>{visible ? "Hide" : "Show"}</Text>
          </Pressable>
        </View>
      </View>
    );
  },
);

export default PasswordField;

const styles = themedStyles(() => ({
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 8,
  },
  box: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.cream,
    paddingLeft: 14,
    paddingRight: 6,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 12,
    includeFontPadding: false,
  },
  toggle: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: "center",
  },
  toggleText: { fontSize: 13, fontWeight: "600", color: colors.slate500 },
}));