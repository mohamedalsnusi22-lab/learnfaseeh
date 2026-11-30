// Static client build for the standalone (Vercel) deployment — no Muse
// runtime. Bundles `client/index.html` to `client/dist/` with Bun.build:
// production React bundle, Tailwind via bun-plugin-tailwind, hashed assets.
//
// Run: `bun run build` (from the repo root).

import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const ENTRY = "./client/index.html";
const OUTDIR = "./client/dist";
const PUBLIC_DIR = "./client/public";

if (typeof Bun === "undefined" || typeof Bun.build !== "function") {
  throw new Error("client build must run under Bun");
}

await rm(OUTDIR, { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: [ENTRY],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  throw new Error("client build failed; see logged diagnostics");
}

// Bun writes imported assets to `assets/<name>-<hash>.<ext>` but emits the
// JS/CSS import URL as a bare `./<name>-<hash>.<ext>`. Re-prefix only the
// bare imported-asset URLs to `./assets/...`. This is idempotent
// (`./assets/<f>` does not contain `./<f>`) and never rewrites chunk refs.
const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) {
    continue;
  }
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) {
    await Bun.write(output.path, text);
  }
}

// Files in client/public that no HTML tag references (robots.txt,
// sitemap.xml, og-image.svg, favicon.svg) still have to be served from the
// site root on Vercel, so copy the whole public dir into dist.
await mkdir(OUTDIR, { recursive: true });
for (const name of await readdir(PUBLIC_DIR)) {
  await cp(join(PUBLIC_DIR, name), join(OUTDIR, name), { recursive: true });
}

console.log(`client build ok: ${result.outputs.length} outputs -> ${OUTDIR}`);
