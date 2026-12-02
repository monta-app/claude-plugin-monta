import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildGeminiExtension, EXTENSION_DIR, splitFrontmatter, tomlString } from "./build-gemini-extension.mjs";

const rootDir = join(fileURLToPath(import.meta.url), "..", "..");

test("the committed Gemini CLI extension matches what the generator builds from the skill and the command", () => {
  for (const [file, content] of Object.entries(buildGeminiExtension(rootDir))) {
    assert.equal(
      readFileSync(join(rootDir, EXTENSION_DIR, file), "utf8"),
      content,
      `${join(EXTENSION_DIR, file)} is out of date: run node scripts/build-gemini-extension.mjs`,
    );
  }
});

test("the extension takes its version from the Claude plugin and its key from settings, never a literal secret", () => {
  const manifest = JSON.parse(buildGeminiExtension(rootDir)["gemini-extension.json"]);
  const { version } = JSON.parse(readFileSync(join(rootDir, ".claude-plugin", "plugin.json"), "utf8"));

  assert.equal(manifest.version, version);
  assert.equal(manifest.mcpServers["monta-api"].url, "https://partner-api-mcp.monta.app/mcp");
  assert.equal(manifest.mcpServers["monta-api"].headers["X-Monta-Auth"], "${MONTA_CLIENT_ID}:${MONTA_CLIENT_SECRET}");
  assert.deepEqual(
    manifest.settings.map(({ envVar, sensitive }) => [envVar, sensitive]),
    [
      ["MONTA_CLIENT_ID", false],
      ["MONTA_CLIENT_SECRET", true],
    ],
  );
});

test("the context file carries the skill's whole body, and the command its prompt with Gemini's argument placeholder", () => {
  const files = buildGeminiExtension(rootDir);
  const skill = splitFrontmatter(
    readFileSync(join(rootDir, "skills", "monta-charger-troubleshooting", "SKILL.md"), "utf8"),
    "SKILL.md",
  );

  assert.ok(files["GEMINI.md"].endsWith(skill.body));
  assert.match(files[join("commands", "diagnose.toml")], /\{\{args\}\}/);
  assert.doesNotMatch(files[join("commands", "diagnose.toml")], /\$ARGUMENTS/);
});

test("frontmatter is split from the body, and a file without it is refused", () => {
  assert.deepEqual(splitFrontmatter('---\nname: x\ndescription: "Say y"\n---\n\nBody\n', "f.md"), {
    fields: { name: "x", description: "Say y" },
    body: "Body\n",
  });
  assert.throws(() => splitFrontmatter("Body\n", "f.md"), /f\.md does not start with YAML frontmatter/);
});

test("a TOML string escapes backslashes and quotes, so three quotes in the text can't end it", () => {
  assert.equal(tomlString('a \\ b """ c\n'), '"""\na \\\\ b \\"\\"\\" c\n"""');
});
