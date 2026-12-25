/** Committed generated pages must match the modules that build them. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildPageHtml } from "../apps/movement-schema-site/src/content.mjs";
import { renderShellHtml } from "../apps/movement-workbench/src/shell.mjs";

const page = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the Workbench page matches its shell", () => {
  assert.ok(page("apps/movement-workbench/src/index.html") === renderShellHtml(), "regenerate apps/movement-workbench/src/index.html");
});

test("the schema site page matches its content", () => {
  assert.ok(page("apps/movement-schema-site/index.html") === buildPageHtml(), "regenerate apps/movement-schema-site/index.html");
});
