// Cross-platform extension build: runs one Vite build per entry with EXTENSION_ENTRY set,
// then verifies the bundles. Replaces the POSIX-only `EXTENSION_ENTRY=x vite build` chain.
import { spawnSync } from "node:child_process";

const entries = ["content", "popup", "background"];

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

for (const entry of entries) {
  run("npx", ["vite", "build", "--config", "extension/vite.config.ts"], { EXTENSION_ENTRY: entry });
}

run("node", ["scripts/verify-extension-build.mjs"]);
