import fs from "node:fs";
import path from "node:path";

const pubkey = (process.env.TAURI_SIGNING_PUBLIC_KEY ?? "").trim();
if (!pubkey) {
  console.log("TAURI_SIGNING_PUBLIC_KEY is empty; skipping tauri.conf.json injection.");
  process.exit(0);
}

const configPath = path.resolve(process.cwd(), "src-tauri", "tauri.conf.json");
const raw = fs.readFileSync(configPath, "utf8");
const config = JSON.parse(raw);

config.plugins = config.plugins ?? {};
config.plugins.updater = config.plugins.updater ?? {};
config.plugins.updater.pubkey = pubkey;

if (!Array.isArray(config.plugins.updater.endpoints) || config.plugins.updater.endpoints.length === 0) {
  config.plugins.updater.endpoints = [
    "https://github.com/merteren97/AtrisTube/releases/latest/download/latest.json",
  ];
}

fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
console.log(`Injected updater public key into ${configPath}.`);
