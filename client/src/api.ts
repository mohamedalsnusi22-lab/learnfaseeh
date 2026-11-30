// Local progress store for the standalone (Vercel) build.
//
// The Muse artifact version of this file called server actions through the
// Muse SDK; here the same `api` surface reads/writes the browser's
// localStorage instead, so progress (XP, streak, favorites, completed
// lessons) is saved on the learner's own device with no server and no login.
//
// Shapes mirror `server/src/actions.ts` (kept in this repo as reference):
//   getState -> { progress, favorites, enrolled }
//   toggleLesson({ languageCode, stage, lessonIndex }) -> { completed }
//   toggleFavorite({ languageCode }) -> { favorite }
//   enroll({ languageCode }) -> { enrolled }
//   resetLanguageProgress({ languageCode }) -> { ok: true }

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

interface StoredState {
  progress: ProgressRow[];
  favorites: string[];
  enrolled: string[];
}

function emptyState(): StoredState {
  return { progress: [], favorites: [], enrolled: [] };
}

function load(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyState();
    const p = parsed as Partial<StoredState>;
    return {
      progress: Array.isArray(p.progress) ? p.progress : [],
      favorites: Array.isArray(p.favorites) ? p.favorites : [],
      enrolled: Array.isArray(p.enrolled) ? p.enrolled : [],
    };
  } catch {
    return emptyState();
  }
}

function save(state: StoredState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode): progress just won't persist.
  }
}

export const api = {
  async getState(_args: Record<string, never>): Promise<StateResponse> {
    return load();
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
      return { completed: false };
    }
    state.progress.push({ ...args, completedAt: new Date().toISOString() });
    if (!state.enrolled.includes(args.languageCode)) {
      state.enrolled.push(args.languageCode);
    }
    save(state);
    return { completed: true };
  },

  async toggleFavorite(args: { languageCode: string }): Promise<{ favorite: boolean }> {
    const state = load();
    const idx = state.favorites.indexOf(args.languageCode);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      save(state);
      return { favorite: false };
    }
    state.favorites.push(args.languageCode);
    save(state);
    return { favorite: true };
  },

  async enroll(args: { languageCode: string }): Promise<{ enrolled: boolean }> {
    const state = load();
    if (!state.enrolled.includes(args.languageCode)) {
      state.enrolled.push(args.languageCode);
      save(state);
    }
    return { enrolled: true };
  },

  async resetLanguageProgress(args: { languageCode: string }): Promise<{ ok: true }> {
    const state = load();
    state.progress = state.progress.filter((r) => r.languageCode !== args.languageCode);
    save(state);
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
