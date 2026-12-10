import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import Ajv from "ajv-draft-04";
import {
  APP_PACKAGE_DIR,
  buildInstructions,
  buildM365Agent,
  INSTRUCTIONS_MAX_LENGTH,
  MCP_SERVER_URL,
  OAUTH_REGISTRATION_PLACEHOLDER,
  PINNED_TOOL_NAMES,
} from "./build-m365-agent.mjs";
import { SKILL, splitFrontmatter } from "./build-gemini-extension.mjs";
import { appPackageFiles, zip } from "./package-m365-agent.mjs";

const rootDir = join(fileURLToPath(import.meta.url), "..", "..");
const SCHEMAS = join(rootDir, "scripts", "schemas", "m365");

// Microsoft's published schemas, kept in scripts/schemas/m365 so the check runs offline.
const SCHEMA_FOR = {
  "manifest.json": "app-manifest-1.25.schema.json",
  "declarativeAgent.json": "declarative-agent-1.9.schema.json",
  "ai-plugin.json": "plugin-2.4.schema.json",
};

const validator = (schemaFile) => {
  const schema = JSON.parse(readFileSync(join(SCHEMAS, schemaFile), "utf8"));
  return new Ajv({ strict: false, allErrors: true, validateFormats: false }).compile(schema);
};

test("the committed Copilot agent matches what the generator builds from the skill", () => {
  for (const [file, content] of Object.entries(buildM365Agent(rootDir))) {
    assert.equal(
      readFileSync(join(rootDir, APP_PACKAGE_DIR, file), "utf8"),
      content,
      `${join(APP_PACKAGE_DIR, file)} is out of date: run node scripts/build-m365-agent.mjs`,
    );
  }
});

test("each manifest is valid against Microsoft's schema for its version", () => {
  const files = buildM365Agent(rootDir);
  for (const [file, schemaFile] of Object.entries(SCHEMA_FOR)) {
    const validate = validator(schemaFile);
    const document = JSON.parse(files[file]);
    // The app manifest schema lists $schema; the agent and plugin schemas don't, but Microsoft's samples carry it.
    if (file !== "manifest.json") delete document.$schema;
    assert.ok(validate(document), `${file}: ${JSON.stringify(validate.errors, null, 2)}`);
  }
});

test("the agent's action is the Monta MCP server, signed in with the admin's OAuth registration and never a secret", () => {
  const files = buildM365Agent(rootDir);
  const plugin = JSON.parse(files["ai-plugin.json"]);
  const [runtime] = plugin.runtimes;
  assert.equal(runtime.type, "RemoteMCPServer");
  assert.equal(runtime.spec.url, MCP_SERVER_URL);
  assert.deepEqual(runtime.auth, { type: "OAuthPluginVault", reference_id: OAUTH_REGISTRATION_PLACEHOLDER });
  assert.deepEqual(runtime.run_for_functions, PINNED_TOOL_NAMES);
  assert.deepEqual(
    plugin.functions.map(({ name }) => name),
    PINNED_TOOL_NAMES,
  );
  const tools = JSON.parse(files["mcp-tools.json"]).tools.map(({ name }) => name);
  assert.deepEqual(tools, PINNED_TOOL_NAMES);

  const { version } = JSON.parse(readFileSync(join(rootDir, ".claude-plugin", "plugin.json"), "utf8"));
  assert.equal(JSON.parse(files["manifest.json"]).version, version);
});

test("every tool the skill names is pinned, so Copilot can call it", () => {
  const skill = readFileSync(join(rootDir, SKILL), "utf8");
  for (const name of new Set(skill.match(/`(get-[a-z-]+|[a-z]+_monta_ai[a-z_]*)`/g).map((m) => m.slice(1, -1)))) {
    assert.ok(PINNED_TOOL_NAMES.includes(name), `the skill calls ${name}, which the Copilot agent does not pin`);
  }
});

test("the instructions carry the skill without Claude's commands, within Microsoft's length limit", () => {
  const { instructions } = JSON.parse(buildM365Agent(rootDir)["declarativeAgent.json"]);
  assert.ok(instructions.length <= INSTRUCTIONS_MAX_LENGTH);
  assert.doesNotMatch(instructions, /\/monta:/);
  assert.match(instructions, /## Step 4: Ask Monta AI once/);
  assert.match(instructions, /ask_monta_ai/);
});

test("the generator fails when the skill grows past the limit or loses text it adapts for Copilot", () => {
  const { body } = splitFrontmatter(readFileSync(join(rootDir, SKILL), "utf8"), SKILL);
  assert.throws(() => buildInstructions(body + "x".repeat(INSTRUCTIONS_MAX_LENGTH)), /over Microsoft's limit of 8000/);
  assert.throws(() => buildInstructions(body.replace("point to the setup steps,", "see setup,")), /HOST_REPLACEMENTS/);
  assert.throws(() => buildInstructions(`${body}\nRun /monta:status.`), /only works in Claude/);
});

// Reads back the entries of a ZIP the packager wrote, from its central directory.
const unzip = (buffer) => {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buffer.readUInt16LE(end + 10);
  let at = buffer.readUInt32LE(end + 16);
  const entries = {};
  for (let i = 0; i < count; i += 1) {
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    const dataStart = local + 30 + buffer.readUInt16LE(local + 26);
    entries[name] = inflateRawSync(buffer.subarray(dataStart, dataStart + size));
    at += 46 + nameLength;
  }
  return entries;
};

test("the package zips every file flat, with the admin's registration ID in place of the placeholder", () => {
  const entries = unzip(zip(appPackageFiles(rootDir, "abc-123")));
  assert.deepEqual(Object.keys(entries).sort(), [
    "ai-plugin.json",
    "color.png",
    "declarativeAgent.json",
    "manifest.json",
    "mcp-tools.json",
    "outline.png",
  ]);
  assert.equal(JSON.parse(entries["ai-plugin.json"]).runtimes[0].auth.reference_id, "abc-123");
  assert.deepEqual(entries["color.png"], readFileSync(join(rootDir, APP_PACKAGE_DIR, "color.png")));
});

test("the release package keeps the placeholder, so an admin can put their registration ID in it", () => {
  const entries = unzip(zip(appPackageFiles(rootDir, OAUTH_REGISTRATION_PLACEHOLDER)));
  for (const [name, data] of Object.entries(entries)) {
    assert.deepEqual(data, readFileSync(join(rootDir, APP_PACKAGE_DIR, name)), name);
  }
});

test("the package refuses a registration ID that is missing or could break the JSON", () => {
  assert.throws(() => appPackageFiles(rootDir, undefined), /OAuth client registration ID/);
  assert.throws(() => appPackageFiles(rootDir, 'a"b'), /OAuth client registration ID/);
});
