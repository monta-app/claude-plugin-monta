import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { APP_PACKAGE_DIR, OAUTH_REGISTRATION_PLACEHOLDER } from "./build-m365-agent.mjs";

// Zips plugins/monta-m365-copilot/appPackage into the app package an IT admin uploads to Microsoft 365,
// with the OAuth client registration ID from their Teams developer portal in ai-plugin.json.
// Package layout: https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/package-plugin

// Teams developer portal registration IDs are opaque tokens; refuse anything that could break the JSON.
const REGISTRATION_ID = /^[A-Za-z0-9._-]{1,128}$/;

export const appPackageFiles = (rootDir, registrationId) => {
  if (!REGISTRATION_ID.test(registrationId ?? "")) {
    throw new Error(
      "Pass the OAuth client registration ID from the Teams developer portal (letters, digits, '.', '_' or '-')",
    );
  }
  const dir = join(rootDir, APP_PACKAGE_DIR);
  return readdirSync(dir)
    .sort()
    .map((name) => {
      let data = readFileSync(join(dir, name));
      if (name === "ai-plugin.json") {
        const text = data.toString("utf8");
        if (!text.includes(OAUTH_REGISTRATION_PLACEHOLDER)) {
          throw new Error(`${name} has no ${OAUTH_REGISTRATION_PLACEHOLDER} to replace`);
        }
        data = Buffer.from(text.replaceAll(OAUTH_REGISTRATION_PLACEHOLDER, registrationId), "utf8");
      }
      return { name, data };
    });
};

// A ZIP file (PKWARE APPNOTE 4.3.7 and 4.3.12) of flat entries, deflated, with a fixed timestamp so the same
// input always gives the same bytes.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

export const zip = (files) => {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, "utf8");
    const compressed = deflateRawSync(data);
    const checksum = crc32(data);
    const header = (signature, size) => {
      const b = Buffer.alloc(size);
      b.writeUInt32LE(signature, 0);
      return b;
    };
    const local = header(0x04034b50, 30);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, compressed);

    const central = header(0x02014b50, 46);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [registrationId, out = "monta-m365-copilot.zip"] = process.argv.slice(2);
  const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const path = resolve(out);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, zip(appPackageFiles(rootDir, registrationId)));
  console.log(`Wrote ${path}`);
}
