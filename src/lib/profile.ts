// src/lib/profile.ts
// Your profile: username, picture, password and sign-out. Same tables, bucket and rules
// as the website's profile page. Also tells the menu button when your picture changes.

import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";
import { randomUUID } from "expo-crypto";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";

// ============================================================
// Config
// ============================================================

export const AVATAR_BUCKET = "avatars";
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
// JPEG files can end in .jpg or .jpeg; both are the same format (image/jpeg)
const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/;

export interface Profile {
  username: string | null;
  avatar_url: string | null;
  created_at: string | null;
}

export interface ShelfSummary {
  books: number;
  finished: number;
  familyName: string | null;
}

// ============================================================
// Profile changes (so the menu button updates straight away)
// ============================================================

type ProfilePatch = Partial<Pick<Profile, "username" | "avatar_url">>;
const listeners = new Set<(p: ProfilePatch) => void>();
export function onProfileChange(fn: (p: ProfilePatch) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function emitProfileChange(p: ProfilePatch) {
  listeners.forEach((fn) => fn(p));
}

// ============================================================
// Helpers
// ============================================================

export function validateUsername(value: string): string | null {
  if (value.length < 3) return "Use at least 3 characters.";
  if (value.length > 30) return "Use 30 characters or fewer.";
  if (!USERNAME_PATTERN.test(value))
    return "Use only letters, numbers, underscores, dots and hyphens.";
  return null;
}

export function passwordChecks(password: string) {
  return [
    { label: "At least 8 characters", met: password.length >= 8 },
    {
      label: "A letter and a number",
      met: /[a-zA-Z]/.test(password) && /\d/.test(password),
    },
    {
      label: "A symbol or 12+ characters",
      met: /[^a-zA-Z0-9]/.test(password) || password.length >= 12,
    },
  ];
}

export function formatLongDate(value?: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function isEmailUser(user: User | null) {
  const providers = (user?.app_metadata?.providers as string[] | undefined) ?? [
    user?.app_metadata?.provider as string,
  ];
  return providers.includes("email");
}

/** The real file type from its first bytes, not from the file name or what the picker says */
function sniffImageType(bytes: Uint8Array): string | null {
  // JPEG (.jpg and .jpeg): starts FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "image/png";
  const ascii = String.fromCharCode(...bytes.slice(0, 12));
  // WebP: "RIFF" .... "WEBP"
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP")
    return "image/webp";
  // iPhone photos (HEIC/HEIF): "....ftypheic" and similar
  if (
    ascii.slice(4, 8) === "ftyp" &&
    /^(hei|hev|mif|msf|avi)/.test(ascii.slice(8, 11))
  )
    return "image/heic";
  return null;
}

/** Only https URLs from our own Supabase project are shown as pictures */
export function safeAvatarUrl(url: string | null | undefined) {
  if (!url) return null;
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  if (!url.startsWith("https://")) return null;
  if (
    base &&
    !url.startsWith(`${base}/storage/v1/object/public/${AVATAR_BUCKET}/`)
  )
    return null;
  return url;
}

// ============================================================
// Load
// ============================================================

export async function loadProfile(userId: string): Promise<Profile | null> {
  // No row yet is normal for first-time users
  const { data, error } = await supabase
    .from("profiles")
    .select("username, avatar_url, created_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.warn("Profile load failed:", error.message);
    throw new Error(
      "Your profile details couldn't be loaded. Pull down to try again.",
    );
  }
  return (data as Profile | null) ?? null;
}

/** A few numbers for the identity card. Failures just leave them out. */
export async function loadShelfSummary(
  userId: string,
): Promise<ShelfSummary | null> {
  try {
    const [all, finished, membership] = await Promise.all([
      supabase
        .from("books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "finished"),
      supabase
        .from("family_members")
        .select("family_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle(),
    ]);
    let familyName: string | null = null;
    const familyId = (membership.data as { family_id?: string } | null)
      ?.family_id;
    if (familyId) {
      const { data } = await supabase
        .from("families")
        .select("name")
        .eq("id", familyId)
        .maybeSingle();
      familyName = (data as { name?: string } | null)?.name ?? null;
    }
    return { books: all.count ?? 0, finished: finished.count ?? 0, familyName };
  } catch {
    return null;
  }
}

// ============================================================
// Username (creates the profile row on first save)
// ============================================================

export async function saveUsername(userId: string, username: string) {
  const { error } = await supabase
    .from("profiles")
    .upsert(
      { id: userId, username, updated_at: new Date().toISOString() },
      { onConflict: "id" },
    );
  if (error) {
    console.warn("Username save failed:", error.message);
    throw new Error(
      error.code === "23505"
        ? `@${username} is taken. Try another username.`
        : "Your username couldn't be saved. Try again.",
    );
  }
  emitProfileChange({ username });
}

// ============================================================
// Picture: upload new → save profile → remove old files
// ============================================================

const AVATAR_SIZE = 512; // px, square: sharp on any screen, small to download

/**
 * Turn whatever the phone gave us (HEIC, PNG, a huge JPEG, a photo with GPS data)
 * into a 512×512 JPEG. Re-encoding also strips the photo's metadata, including location.
 */
async function toAvatarJpeg(uri: string) {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(original.width, original.height);
  const square = ImageManipulator.manipulate(uri)
    .crop({
      originX: Math.floor((original.width - side) / 2),
      originY: Math.floor((original.height - side) / 2),
      width: side,
      height: side,
    })
    .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  const rendered = await square.renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.85,
  });
  return saved.uri;
}

/** Read a local file's bytes. fetch() can return the wrong bytes for file:// on some phones. */
async function readBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === "web") return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");

export async function uploadAvatar(
  userId: string,
  file: { uri: string; fileSize?: number | null },
) {
  let jpegUri: string;
  try {
    jpegUri = await toAvatarJpeg(file.uri);
  } catch (e) {
    console.warn("Avatar conversion failed:", (e as Error).message);
    throw new Error("That picture couldn't be opened. Try a different one.");
  }

  const body = await readBytes(jpegUri);
  if (body.byteLength > MAX_AVATAR_BYTES)
    throw new Error("That image is over 5 MB. Choose a smaller one.");

  // Still check the real bytes before uploading, as the website does
  const head = new Uint8Array(body.slice(0, 12));
  const sniffed = sniffImageType(head);
  const type = sniffed && AVATAR_TYPES[sniffed] ? sniffed : null;
  if (!type) {
    console.warn(
      `Avatar type check failed: ${body.byteLength} bytes, starts ${hex(head)}`,
    );
    throw new Error("Use a JPG, JPEG, PNG or WebP image.");
  }

  const fileName = `${randomUUID()}.${AVATAR_TYPES[type]}`;
  const path = `${userId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, body, {
      contentType: type,
      cacheControl: "3600",
      upsert: false,
    });
  if (uploadError) {
    console.warn("Avatar upload failed:", uploadError.message);
    throw new Error("Your picture didn't upload. Try again.");
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      avatar_url: publicUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (profileError) {
    console.warn("Avatar profile update failed:", profileError.message);
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    throw new Error(
      "Your picture couldn't be saved to your profile. Try again.",
    );
  }

  // Clean up older pictures only after the new one is live
  const { data: existing } = await supabase.storage
    .from(AVATAR_BUCKET)
    .list(userId);
  const stale = (existing ?? [])
    .filter((f) => f.name !== fileName)
    .map((f) => `${userId}/${f.name}`);
  if (stale.length) {
    const { error } = await supabase.storage.from(AVATAR_BUCKET).remove(stale);
    if (error) console.warn("Old avatar cleanup failed:", error.message);
  }

  emitProfileChange({ avatar_url: publicUrl });
  return publicUrl;
}

// Clear the profile first, then delete the files
export async function removeAvatar(userId: string) {
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: null, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) {
    console.warn("Avatar removal failed:", error.message);
    throw new Error("Your picture couldn't be removed. Try again.");
  }
  const { data: existing } = await supabase.storage
    .from(AVATAR_BUCKET)
    .list(userId);
  const paths = (existing ?? []).map((f) => `${userId}/${f.name}`);
  if (paths.length) {
    const { error: removeError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .remove(paths);
    if (removeError)
      console.warn("Avatar file cleanup failed:", removeError.message);
  }
  emitProfileChange({ avatar_url: null });
}

// ============================================================
// Password (Supabase Auth, not the profiles table)
// ============================================================

export async function changePassword(
  email: string,
  current: string,
  next: string,
) {
  // Re-check the current password before allowing a change
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email,
    password: current,
  });
  if (verifyError) throw new Error("Your current password is incorrect.");

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    console.warn("Password update failed:", error.message);
    const code = (error as { code?: string }).code;
    if (code === "weak_password")
      throw new Error(
        "That password is too weak. Make it longer or add more variety.",
      );
    if (code === "same_password")
      throw new Error(
        "Choose a password that's different from your current one.",
      );
    if (code === "reauthentication_needed")
      throw new Error("For security, sign out and back in, then try again.");
    throw new Error("Your password couldn't be changed. Try again.");
  }
}

// ============================================================
// Sign out
// ============================================================

/** scope "global" signs you out on every device (useful if a phone is lost) */
export async function signOut(scope: "local" | "global" = "local") {
  const { error } = await supabase.auth.signOut({ scope });
  if (error)
    throw new Error("Sign out failed. Check your connection and try again.");
}
