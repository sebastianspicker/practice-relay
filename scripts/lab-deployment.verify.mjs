/** Static checks for mistakes in the lab stacks that only a Docker run would otherwise reveal. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { findTrackedProtectedPaths } from "./verify-public-hygiene.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const stacks = ["docker-compose.campus-lab.yml", "docker-compose.production-lab.yml"];

test("every documented secret copy also makes the files private", () => {
  for (const path of ["deploy/README.md", "deploy/secrets/README.md"]) {
    assert.match(read(path), /cp deploy\/secrets\/example\/\* deploy\/secrets\/local\/\nchmod 600 deploy\/secrets\/local\/\*/u, path);
  }
});

test("the MinIO guards reject every committed placeholder and accept a real value", () => {
  const directory = mkdtempSync(join(tmpdir(), "practice-relay-guard-"));
  try {
    const refuses = (pattern, value) => {
      const file = join(directory, "secret");
      writeFileSync(file, value);
      const script = `case "$(cat "$1")" in ${pattern}) echo refused ;; esac`;
      return execFileSync("/bin/sh", ["-c", script, "sh", file], { encoding: "utf8" }).trim() === "refused";
    };
    for (const stack of stacks) {
      const patterns = [...read(stack).matchAll(/^\s+(\*\[Rr\]\S+)\)$/gmu)].map((match) => match[1]);
      assert.equal(patterns.length, 2, stack);
      for (const pattern of patterns) {
        for (const name of readdirSync(new URL("deploy/secrets/example/", root)).filter((entry) => entry.startsWith("minio"))) {
          assert.ok(refuses(pattern, read(`deploy/secrets/example/${name}`)), `${stack}: ${name}`);
        }
        assert.equal(refuses(pattern, "k3v9-long-random-value"), false);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the campus lab mounts sources read-only and shares the simulator's signing mode", () => {
  const campus = read(stacks[0]);
  for (const mount of campus.matchAll(/^\s+- (\.[^\s:]*:\S+)$/gmu)) assert.match(mount[1], /:ro$/u);
  assert.doesNotMatch(campus, /LTI_KEYS_DIR|GENERATE_RSA|\.modules\.yaml/u);
});

test("the API image ends as an unprivileged user", () => {
  assert.equal([...read("deploy/Dockerfile.practice-relay-api").matchAll(/^USER (\S+)$/gmu)].at(-1)?.[1], "node");
});

test("tracked secrets and local state are reported, documented placeholders are not", () => {
  assert.deepEqual(findTrackedProtectedPaths([
    "deploy/secrets/local/auth", "deploy/secrets/example/auth", ".env", ".env.example", "data/README.md", "data/x.json", "apps/relay-web/src/data/a.mjs",
  ]), ["deploy/secrets/local/auth", ".env", "data/x.json"]);
});
