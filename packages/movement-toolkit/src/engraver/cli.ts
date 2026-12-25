#!/usr/bin/env node
/**
 * Command-line Motif-to-SVG engraver.
 * Why: MvEI fixtures need a scriptable reference-rendering path for validation.
 */
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { renderMotifToSvg } from "./index.js";
import { neutralizeTerminalScalar } from "../reference-reader/index.mjs";

function main() {
  const input = process.argv[2];
  const output = process.argv[3];
  if (!input) {
    console.error("Usage: mvei-engrave <motif.json> [out.svg]");
    process.exit(2);
  }
  try {
    const svg = renderMotifToSvg(JSON.parse(readFileSync(resolve(input), "utf8")));
    if (output) {
      writeFileSync(resolve(output), svg, "utf8");
      console.log("Wrote", neutralizeTerminalScalar(output));
    } else {
      process.stdout.write(svg);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`ERROR: ${neutralizeTerminalScalar(message)}`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : "";
if (import.meta.url === entry) main();
