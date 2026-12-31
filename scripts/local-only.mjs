#!/usr/bin/env node
/**
 * Runs a command with the local database from .env, or refuses to run it.
 *
 * `next start` and `next build` read .env.production first, and that file points at the LIVE database.
 * Next.js never replaces a variable that is already set, so setting it here keeps local runs off live data.
 *
 * Usage: node scripts/local-only.mjs <command> [args]
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const NAMES = ["DATABASE_URL", "DIRECT_DATABASE_URL"];

function refuse(reason) {
  console.error(`\n[local-only] Stopped: ${reason}\n[local-only] Nothing was started, so no data was touched.\n`);
  process.exit(1);
}

let file;
try {
  file = readFileSync(".env", "utf8");
} catch {
  refuse("there is no .env file with a local DATABASE_URL. Copy .env.example to .env first.");
}

const env = { ...process.env };
for (const name of NAMES) {
  const value = file.match(new RegExp(`^\\s*${name}\\s*=\\s*(.*?)\\s*$`, "m"))?.[1].replace(/^(["'])(.*)\1$/, "$2");
  let host = "";
  try {
    host = new URL(value).hostname;
  } catch {
    refuse(`${name} in .env is missing or isn't a database address.`);
  }
  if (!LOCAL_HOSTS.has(host)) refuse(`${name} in .env points at ${host}, which is not this computer.`);
  env[name] = value;
}

const command = process.argv.slice(2).join(" ");
if (!command) refuse("no command was given.");
console.log("[local-only] Using the database on this computer.");
spawn(command, { stdio: "inherit", shell: true, env }).on("exit", (code) => process.exit(code ?? 1));
