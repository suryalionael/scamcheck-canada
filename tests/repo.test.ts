import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";

test("private and downloaded messages are never in Git", () => {
  const files = execSync("git ls-files", { encoding: "utf8" }).split("\n");
  expect(files.filter((f) => /^(private|data\/raw)\//.test(f))).toEqual([]);
  for (const path of ["private/real-messages.csv", "data/raw/SMSSpamCollection"]) {
    expect(() => execSync(`git check-ignore -q ${path}`)).not.toThrow();
  }
});

test("the compressed model is under 300 KB", () => {
  expect(gzipSync(readFileSync("src/data/model.json")).length).toBeLessThan(300_000);
});

test("no result wording calls a message safe", () => {
  for (const file of ["src/lib/checker.ts", "src/lib/warnings.ts", "src/pages/index.astro"]) {
    expect(readFileSync(file, "utf8")).not.toMatch(/\bsafe(ly)?\b/i);
  }
});
