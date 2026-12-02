# Supabase login + cross-device progress sync — notes (Vercel copy only)

> This file lives at the repo root (outside `client/`), so it is NOT deployed.
> It documents the Supabase work done on 2026-12-02 in
> `/home/hatch/workspace/faseeh-vercel`. The artifact at
> `~/workspace/ts-spaces/fsyh` was NOT touched.

## Project

- Supabase project: **learnfaseeh**, region Frankfurt (eu-central-1), free plan
- Project URL: `https://icjqvcfvvzmzhvztybmo.supabase.co`
- Table: `public.user_progress`
  (`user_id uuid primary key references auth.users(id) on delete cascade`,
  `state jsonb not null`, `updated_at timestamptz not null`), with RLS so each
  user can only select/insert/update their own row (`auth.uid() = user_id`).
- Auth method: email magic link (`signInWithOtp`). Google sign-in is NOT
  enabled on this Supabase project ("Unsupported provider").

## Files changed

- `package.json` + `bun.lock` — added `@supabase/supabase-js@2.120.0`
  (`bun add @supabase/supabase-js`; no scripts changed).
- `client/src/supabase.ts` — NEW. Creates the client from
  `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, falling
  back to the learnfaseeh URL and the publishable anon key embedded in the
  file. The anon key is publishable by design; RLS protects the data.
- `client/src/api.ts` — localStorage (`faseeh-state-v1`) stays the local
  cache and offline fallback. New behavior when a Supabase session exists:
  - `getState()` fetches the user's `user_progress` row and merges by
    `updated_at`: remote wins when newer, local wins when newer (and is then
    pushed up); no remote row yet → local is kept and uploaded.
  - Every mutation (`toggleLesson`, `toggleFavorite`, `enroll`,
    `resetLanguageProgress`) saves locally as before, then schedules a
    debounced (~2 s) upsert of the full state JSON.
  - Not signed in, or cloud unreachable / table missing: exactly the old
    local-only behavior. Sync never deletes local progress and never
    overwrites a newer local copy with an older remote one.
  - Stored state gained an optional `updatedAt` field (additive; old saved
    states without it still load fine).
- `client/src/App.tsx` — new `AuthBox` component rendered at the top of the
  app on every screen, matching the existing Arabic RTL style:
  - signed out: email input + button "أرسل رابط الدخول" → `signInWithOtp`
    (redirect back to `window.location.origin`); success shows
    "تم إرسال رابط الدخول إلى بريدك".
  - signed in: shows the signed-in email + "تسجيل الخروج" button
    (`signOut`), plus "تقدّمك يتزامن بين أجهزتك".
  - `onAuthStateChange` updates the session state and invalidates the
    `["state"]` query, so sign-in/sign-out reloads and merges progress.
  - Untouched: `SafeAreaTopScrim` import (`./SafeAreaTopScrim`), lesson
    counts, AdSense snippet in `index.html`, manifest orientation `"any"`.

## Verification (2026-12-02)

- `bun run typecheck` ✅ clean. `bun run build` ✅ ok (5 outputs).
- Bundle `client/dist/assets/index-kgxvwxxb.js`: **16,924,988 bytes**,
  contains the Supabase URL marker and `user_progress`; round-44 markers
  still present ("courtroom" 1, "power of attorney" 5, "taskulamppu" 6);
  AdSense snippet in `dist/index.html`; manifest orientation `"any"`.
- Table probe: `GET /rest/v1/user_progress` as anon returns 401
  "permission denied for table user_progress" — the table EXISTS (that
  error only appears for an existing table), anon correctly has no access.

## ⚠️ OPEN ISSUES — read before pushing/deploying

1. **BUNDLE OVER THE LOAD THRESHOLD — DO NOT DEPLOY YET.** The bundle is
   **16,924,988 bytes**, i.e. ~54 KB above the ~16.87 MB single-file
   load-failure threshold (round-44 bundle was 16,682,810; Supabase added
   ~242 KB). The next artifact round must convert another data file to the
   shared-reference storage representation first (as was done for
   data29.ts in round 44: 640 KB → 273 KB) to regain margin, then rebuild
   and re-check the size before any push.
2. **Check the `authenticated` grants.** The anon probe proves the table
   exists and anon is locked out (correct), but it cannot prove the
   `authenticated` role can read/write it. RLS policies alone are not
   enough — the role also needs table privileges. If the first real sign-in
   fails to sync (PostgREST 42501), run in the Supabase SQL editor:
   `GRANT SELECT, INSERT, UPDATE ON public.user_progress TO authenticated;`
   (and keep `GRANT ... TO anon` revoked).
3. **Magic-link redirect allow-list.** `signInWithOtp` redirects back to
   `window.location.origin`. In Supabase Dashboard → Authentication → URL
   Configuration, set Site URL to `https://learnfaseeh.vercel.app` and add
   it to Redirect URLs, otherwise the emailed link may not return to the
   site (or Supabase may reject the request).
4. **Env vars (optional).** `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
   can be set in Vercel to override the embedded fallback values; without
   them the embedded learnfaseeh values are used.

## What future artifact-round syncs must preserve

- `client/src/supabase.ts` — never deleted or overwritten (the artifact
  has no such file).
- The sync code in `client/src/api.ts` (imports, `updatedAt`, `fetchRemote`,
  `pushToRemote`, `schedulePush`, merge logic in `getState`, `schedulePush()`
  calls in the mutations) — a plain copy of the artifact's `api.ts` would
  wipe it. After copying, re-apply the Supabase parts (or keep this file
  out of the sync and only take genuine content changes from the artifact).
- The `AuthBox` component, the `supabase`/`Session` imports, the session
  `useEffect`, and the `<AuthBox session={session} />` line in
  `client/src/App.tsx` — a plain copy of the artifact's `App.tsx` would
  wipe them. Re-apply after every App.tsx copy, same as the existing
  SafeAreaTopScrim adaptation.
- `@supabase/supabase-js` in `package.json` / `bun.lock`.
