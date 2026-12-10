// src/lib/family.ts
// Family library: who's in your family, everyone's books, and invitations.
// Same tables and rules as the website's family page.

import { signCovers } from "@/lib/library";
import { supabase } from "@/lib/supabase";
import { SITE_URL } from "@/lib/wishlist";
import { randomUUID } from "expo-crypto";

// ============================================================
// Types
// ============================================================

export interface Family {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface Member {
  user_id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  joined_at: string;
}

export interface MemberMeta {
  isMe: boolean;
  /** Short label for chips and badges: "You", "@username" or display name */
  label: string;
  /** Full identity for lists: "@username" or display name */
  name: string;
  avatarUrl: string | null;
  color: string;
}

export interface FamilyBook {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
  custom_cover_path: string | null;
  status: string | null;
  isbn_13: string | null;
  isbn_10: string | null;
  added_at: string | null;
  created_at: string;
}

export interface FamilyInvite {
  id: string;
  invited_email: string;
  status: string;
  created_at: string;
  expires_at: string;
}

export interface FamilyData {
  family: Family | null;
  members: Member[];
  books: FamilyBook[];
  invites: FamilyInvite[];
  /** Set when only part of the page could load */
  warning: string;
}

// ============================================================
// Constants and helpers
// ============================================================

export const MEMBER_COLORS = [
  "#7a947c",
  "#9a86b9",
  "#c5a24a",
  "#0f172a",
  "#b07a6a",
  "#5f7f99",
];

export const STATUS_FILTERS = [
  { value: "all", label: "Any status" },
  { value: "reading", label: "Reading" },
  { value: "want_to_read", label: "Want to read" },
  { value: "finished", label: "Finished" },
] as const;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FALLBACK_META: MemberMeta = {
  isMe: false,
  label: "Family",
  name: "Family member",
  avatarUrl: null,
  color: MEMBER_COLORS[0],
};

export function initials(name: string) {
  const parts = name
    .replace(/^@/, "")
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function buildMemberMeta(members: Member[], userId: string | null) {
  const map: Record<string, MemberMeta> = {};
  members.forEach((member, i) => {
    const isMe = member.user_id === userId;
    const name = member.username ? `@${member.username}` : member.display_name;
    map[member.user_id] = {
      isMe,
      name,
      label: isMe ? "You" : name,
      avatarUrl: member.avatar_url,
      color: MEMBER_COLORS[i % MEMBER_COLORS.length],
    };
  });
  return map;
}

// ============================================================
// Load
// ============================================================

const EMPTY: FamilyData = {
  family: null,
  members: [],
  books: [],
  invites: [],
  warning: "",
};

/** Throws with a friendly message when the family can't be loaded at all */
export async function loadFamily(userId: string): Promise<FamilyData> {
  const { data: membership, error: membershipError } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (membershipError) {
    console.warn("Membership query failed:", membershipError.message);
    throw new Error(
      "We couldn't check your family membership. Pull down to try again.",
    );
  }
  if (!membership) return EMPTY;

  const familyId = (membership as { family_id: string }).family_id;

  const [familyResult, membersResult, invitesResult] = await Promise.all([
    supabase.from("families").select("*").eq("id", familyId).single(),
    supabase.rpc("family_member_profiles", { fid: familyId }),
    supabase
      .from("family_invites")
      .select("id, invited_email, status, created_at, expires_at")
      .eq("family_id", familyId)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ]);

  if (familyResult.error || !familyResult.data) {
    console.warn("Family load failed:", familyResult.error?.message);
    throw new Error("We couldn't load your family. Pull down to try again.");
  }

  // Members: the RPC gives names, usernames and avatars in one call; otherwise rows + profiles
  let members: Member[];
  if (membersResult.error) {
    console.warn(
      "family_member_profiles unavailable, falling back:",
      membersResult.error.message,
    );
    const { data: rows, error: rowsError } = await supabase
      .from("family_members")
      .select("user_id, joined_at")
      .eq("family_id", familyId)
      .order("joined_at", { ascending: true });
    if (rowsError)
      throw new Error(
        "We couldn't load your family members. Pull down to try again.",
      );
    const ids = (rows ?? []).map((r) => r.user_id as string);
    const { data: profileRows, error: profilesError } = ids.length
      ? await supabase
          .from("profiles")
          .select("id, username, avatar_url")
          .in("id", ids)
      : { data: [], error: null };
    if (profilesError)
      console.warn("Profiles load failed:", profilesError.message);
    const byId = new Map(
      (profileRows ?? []).map((p) => [
        p.id as string,
        p as { username: string | null; avatar_url: string | null },
      ]),
    );
    members = (rows ?? []).map((row, i) => {
      const profile = byId.get(row.user_id as string);
      return {
        user_id: row.user_id as string,
        joined_at: row.joined_at as string,
        username: profile?.username ?? null,
        avatar_url: profile?.avatar_url ?? null,
        display_name: profile?.username || `Member ${i + 1}`,
      };
    });
  } else {
    members = ((membersResult.data ?? []) as Member[]).map((m) => ({
      ...m,
      username: m.username ?? null,
      avatar_url: m.avatar_url ?? null,
    }));
  }

  if (invitesResult.error)
    console.warn("Invites load failed:", invitesResult.error.message);
  const invites = invitesResult.error
    ? []
    : ((invitesResult.data ?? []) as FamilyInvite[]);

  const memberIds = members.map((m) => m.user_id);
  if (memberIds.length === 0)
    return {
      family: familyResult.data as Family,
      members,
      books: [],
      invites,
      warning: "",
    };

  const { data: booksData, error: booksError } = await supabase
    .from("books")
    .select(
      "id, user_id, title, author, cover_url, custom_cover_path, status, isbn_13, isbn_10, added_at, created_at",
    )
    .in("user_id", memberIds)
    .order("created_at", { ascending: false });

  if (booksError) {
    console.warn("Family books load failed:", booksError.message);
    return {
      family: familyResult.data as Family,
      members,
      books: [],
      invites,
      warning: "We couldn't load the shared shelves. Pull down to try again.",
    };
  }

  const books = (booksData ?? []) as FamilyBook[];

  // RLS filters rows silently rather than erroring
  const owners = new Set(books.map((b) => b.user_id));
  if (memberIds.length > 1 && owners.size <= 1)
    console.warn(
      "Only your own books came back. If others have books, the books SELECT policy isn't allowing family access.",
    );

  await signCovers(books).catch(() => {});
  return {
    family: familyResult.data as Family,
    members,
    books,
    invites,
    warning: "",
  };
}

/** Your wishlist, to mark family books you already want (your own books come with the family's) */
export async function loadMyWishlistKeys(userId: string) {
  const { data, error } = await supabase
    .from("wishlist")
    .select("isbn_13, isbn_10, title, author")
    .eq("user_id", userId);
  if (error) console.warn("Wishlist lookup failed:", error.message);
  return (
    (data ?? []) as {
      isbn_13: string | null;
      isbn_10: string | null;
      title: string;
      author: string | null;
    }[]
  ).map((w) => ({
    isbn13: w.isbn_13,
    isbn10: w.isbn_10,
    title: w.title,
    author: w.author,
  }));
}

// ============================================================
// Create a family
// ============================================================

export async function createFamily(userId: string, name: string) {
  const id = randomUUID();

  const { error: familyError } = await supabase
    .from("families")
    .insert({ id, name, created_by: userId });
  if (familyError) {
    console.warn("Family create failed:", familyError.message);
    throw new Error("Your family couldn't be created. Try again.");
  }

  const { error: memberError } = await supabase
    .from("family_members")
    .insert({ family_id: id, user_id: userId });
  if (memberError) {
    console.warn("Adding creator failed:", memberError.message);
    await supabase
      .from("families")
      .delete()
      .eq("id", id)
      .eq("created_by", userId);
    throw new Error("Your family couldn't be set up. Try again.");
  }
}

// ============================================================
// Invite someone
// ============================================================

export type InviteResult =
  | { ok: true }
  | { ok: false; saved: boolean; message: string };

export async function sendInvite(opts: {
  family: Family;
  email: string;
  inviterName: string;
}): Promise<InviteResult> {
  const email = opts.email.trim().toLowerCase();

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user)
    return {
      ok: false,
      saved: false,
      message: "Your sign-in has expired. Sign in again to send invitations.",
    };

  const { data: existing, error: existingError } = await supabase
    .from("family_invites")
    .select("id")
    .eq("family_id", opts.family.id)
    .eq("invited_email", email)
    .eq("status", "pending")
    .maybeSingle();
  if (existingError)
    return {
      ok: false,
      saved: false,
      message: "We couldn't check existing invitations. Try again.",
    };
  if (existing)
    return {
      ok: false,
      saved: false,
      message: `${email} already has a pending invitation.`,
    };

  // Unguessable: this id goes in the invitation link
  const inviteId = randomUUID();
  const { error: inviteError } = await supabase
    .from("family_invites")
    .insert({
      id: inviteId,
      family_id: opts.family.id,
      invited_email: email,
      invited_by: user.id,
    });
  if (inviteError) {
    console.warn("Invite create failed:", inviteError.message);
    return {
      ok: false,
      saved: false,
      message: "The invitation couldn't be created. Try again.",
    };
  }

  // The email is sent by the website's API route (it holds the mail provider key, not the app)
  if (!SITE_URL) {
    console.warn(
      "EXPO_PUBLIC_SITE_URL isn't set, so the invitation email can't be sent.",
    );
    return {
      ok: false,
      saved: true,
      message:
        "The invitation was saved, but the email couldn't be sent from the app. Send it from the website.",
    };
  }

  try {
    const response = await fetch(`${SITE_URL}/api/family-invite`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        email,
        familyName: opts.family.name,
        inviterName: opts.inviterName,
        inviteId,
      }),
    });
    const result = (await response.json().catch(() => null)) as {
      success?: boolean;
    } | null;
    if (!response.ok || !result?.success) {
      console.warn("Invite email failed:", response.status, result);
      return {
        ok: false,
        saved: true,
        message:
          "The invitation was saved, but the email didn't send. Try again later.",
      };
    }
    return { ok: true };
  } catch (e) {
    console.warn("Invite email failed:", (e as Error).message);
    return {
      ok: false,
      saved: true,
      message:
        "The invitation was saved, but the email didn't send. Check your connection.",
    };
  }
}

export function inviterNameFor(
  members: Member[],
  userId: string,
  metadata: Record<string, unknown> | undefined,
  email: string | undefined,
) {
  const mine = members.find((m) => m.user_id === userId);
  return (
    (mine?.username && `@${mine.username}`) ||
    (metadata?.full_name as string) ||
    (metadata?.name as string) ||
    email?.split("@")[0] ||
    "A family member"
  );
}
