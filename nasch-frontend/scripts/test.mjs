// Runs vitest from this folder's canonical path.
//
// On Windows a shell can hand npm "f:\…" while Vite resolves files to
// "F:\…". Node keys modules by the exact string, so the runner and the test
// files then load two copies of vitest and every file fails with "Cannot read
// properties of undefined (reading 'config')". Starting from the real spelling
// gives one copy.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const root = realpathSync.native(join(import.meta.dirname, ".."));
const bin = join(root, "node_modules", "vitest", "vitest.mjs");
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
});
process.exit(r.status ?? 1);
