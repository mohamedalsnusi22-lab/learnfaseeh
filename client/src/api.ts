// Local progress store for the standalone (Vercel) build, with optional
// cross-device sync through Supabase.
//
// The Muse artifact version of this file called server actions through the
// Muse SDK; here the same `api` surface reads/writes the browser's
// localStorage instead, so progress (XP, streak, favorites, completed
// lessons) is saved on the learner's own device with no server and no login.
//
// When the learner signs in (magic link, see `supabase.ts` / AuthBox in
// App.tsx), the local copy also syncs to the `user_progress` table
// (one row per user: user_id, state, updated_at) with row-level security
// restricting each user to their own row:
//   - on load, the cloud copy is fetched and merged: the newer copy wins
//     by `updated_at` (remote wins when newer, local otherwise);
//   - on every local change, the full state is upserted after a ~2 s
//     debounce, so edits don't fire a request per click;
//   - when not signed in, or when the cloud is unreachable, behavior is
//     exactly the old local-only behavior. Sync never deletes local
//     progress and never overwrites a newer local copy with an older
//     remote one.
//
// Shapes mirror `server/src/actions.ts` (kept in this repo as reference):
//   getState -> { progress, favorites, enrolled }
//   toggleLesson({ languageCode, stage, lessonIndex }) -> { completed }
//   toggleFavorite({ languageCode }) -> { favorite }
//   enroll({ languageCode }) -> { enrolled }
//   resetLanguageProgress({ languageCode }) -> { ok: true }

import { supabase } from "./supabase";

export interface ProgressRow {
  languageCode: string;
  stage: string;
  lessonIndex: number;
  completedAt: string;
}

export interface StateResponse {
  progress: ProgressRow[];
  favorites: string[];
  enrolled: string[];
}

const STORAGE_KEY = "faseeh-state-v1";
const SYNC_DEBOUNCE_MS = 2000;

interface StoredState {
  progress: ProgressRow[];
  favorites: string[];
  enrolled: string[];
  /** ISO timestamp of the last local change; decides merge direction. */
  updatedAt?: string;
}

function emptyState(): StoredState {
  return { progress: [], favorites: [], enrolled: [] };
}

function sanitize(value: unknown): StoredState {
  if (!value || typeof value !== "object") return emptyState();
  const p = value as Partial<StoredState>;
  const state: StoredState = {
    progress: Array.isArray(p.progress) ? (p.progress as ProgressRow[]) : [],
    favorites: Array.isArray(p.favorites)
      ? (p.favorites as string[])
      : [],
    enrolled: Array.isArray(p.enrolled) ? (p.enrolled as string[]) : [],
  };
  if (typeof p.updatedAt === "string") state.updatedAt = p.updatedAt;
  return state;
}

function load(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    return sanitize(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

function save(state: StoredState, updatedAt?: string): void {
  state.updatedAt = updatedAt ?? new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode): progress just won't persist.
  }
}

/* ------------------------------ Supabase sync ------------------------------ */

interface RemoteProgressRow {
  state: unknown;
  updated_at: string;
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

async function fetchRemote(userId: string): Promise<RemoteProgressRow | null> {
  try {
    const { data, error } = await supabase
      .from("user_progress")
      .select("state, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as RemoteProgressRow;
  } catch {
    // Table missing / network down: stay local-only.
    return null;
  }
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;

function schedulePush(): void {
  if (pushTimer !== undefined) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = undefined;
    void pushToRemote();
  }, SYNC_DEBOUNCE_MS);
}

async function pushToRemote(): Promise<void> {
  try {
    const userId = await currentUserId();
    if (!userId) return; // not signed in: local-only
    const state = load();
    const { error } = await supabase.from("user_progress").upsert({
      user_id: userId,
      state: {
        progress: state.progress,
        favorites: state.favorites,
        enrolled: state.enrolled,
      },
      updated_at: state.updatedAt ?? new Date().toISOString(),
    });
    if (error) {
      // Missing table / RLS / network: local remains the source of truth.
      return;
    }
  } catch {
    // Never let sync break local progress.
  }
}

export const api = {
  async getState(_args: Record<string, never>): Promise<StateResponse> {
    const local = load();
    const userId = await currentUserId();
    if (!userId) return local;
    const remote = await fetchRemote(userId);
    if (!remote) {
      // Signed in but nothing stored yet: upload what this device has.
      if (
        local.progress.length > 0 ||
        local.favorites.length > 0 ||
        local.enrolled.length > 0
      ) {
        schedulePush();
      }
      return local;
    }
    const remoteAt = Date.parse(remote.updated_at) || 0;
    const localAt = Date.parse(local.updatedAt ?? "") || 0;
    if (remoteAt > localAt) {
      // Another device is newer: adopt its state (and keep the local cache).
      const remoteState = sanitize(remote.state);
      save(remoteState, remote.updated_at);
      return remoteState;
    }
    if (localAt > remoteAt) {
      // This device is newer: push it up so other devices converge.
      schedulePush();
    }
    return local;
  },

  async toggleLesson(args: {
    languageCode: string;
    stage: string;
    lessonIndex: number;
  }): Promise<{ completed: boolean }> {
    const state = load();
    const idx = state.progress.findIndex(
      (r) =>
        r.languageCode === args.languageCode &&
        r.stage === args.stage &&
        r.lessonIndex === args.lessonIndex,
    );
    if (idx >= 0) {
      state.progress.splice(idx, 1);
      save(state);
      schedulePush();
      return { completed: false };
    }
    state.progress.push({ ...args, completedAt: new Date().toISOString() });
    if (!state.enrolled.includes(args.languageCode)) {
      state.enrolled.push(args.languageCode);
    }
    save(state);
    schedulePush();
    return { completed: true };
  },

  async toggleFavorite(args: { languageCode: string }): Promise<{ favorite: boolean }> {
    const state = load();
    const idx = state.favorites.indexOf(args.languageCode);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      save(state);
      schedulePush();
      return { favorite: false };
    }
    state.favorites.push(args.languageCode);
    save(state);
    schedulePush();
    return { favorite: true };
  },

  async enroll(args: { languageCode: string }): Promise<{ enrolled: boolean }> {
    const state = load();
    if (!state.enrolled.includes(args.languageCode)) {
      state.enrolled.push(args.languageCode);
      save(state);
      schedulePush();
    }
    return { enrolled: true };
  },

  async resetLanguageProgress(args: { languageCode: string }): Promise<{ ok: true }> {
    const state = load();
    state.progress = state.progress.filter((r) => r.languageCode !== args.languageCode);
    save(state);
    schedulePush();
    return { ok: true };
  },
};

// Request/response helpers, same meaning as the SDK's `ApiRequest` /
// `ApiResponse`: `ApiRequest<typeof api, "toggleLesson">` is the args type,
// `ApiResponse<typeof api, "getState">` is the resolved response type.
export type ApiRequest<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Parameters<C[K]>[0];
export type ApiResponse<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Awaited<ReturnType<C[K]>>;
