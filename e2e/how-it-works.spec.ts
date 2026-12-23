import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const results = JSON.parse(readFileSync("src/data/results.json", "utf8"));
const percent = (v: number) => (v > 0 && v < 0.005 ? "under 1%" : `${Math.round(v * 100)}%`);

test.beforeEach(async ({ page }) => { await page.goto("/how-it-works"); });

test("both result tables show the published numbers for all three methods", async ({ page }) => {
  for (const [set, name] of [["canadian", "Drafted Canadian messages"], ["uci", "Public text messages"]]) {
    const table = page.getByRole("table", { name });
    for (const [kind, label] of [["nb", "Naive Bayes"], ["lr", "Logistic regression"], ["rule", "Simple keyword rule"]]) {
      const cells = table.getByRole("row", { name: new RegExp(label) }).getByRole("cell");
      for (const [i, rate] of ["recall", "fpr", "precision"].entries()) {
        await expect(cells.nth(i)).toContainText(percent(results.sets[set][kind][rate].value));
      }
    }
  }
});

test("credits the public dataset", async ({ page }) => {
  await expect(page.getByText(/Almeida.*Hidalgo/)).toBeVisible();
  await expect(page.getByRole("link", { name: "10.24432/C5CC84" })).toBeVisible();
  await expect(page.getByText("CC BY 4.0")).toBeVisible();
});

test("says whether real messages have been tested", async ({ page }) => {
  const untested = page.getByText("Not yet tested on real messages");
  if (results.real) await expect(untested).toHaveCount(0);
  else await expect(untested).toBeVisible();
});

test("fits a phone and has no accessibility problems", async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("says which topics the false-alarm rate leaves out", async ({ page }) => {
  await expect(page.getByText(/included none about jobs or banks and money|included none about banks and money or jobs/)).toBeVisible();
});

test("shows every Canadian test message as a square", async ({ page }) => {
  const { scam, legit } = results.bands;
  const scams = page.getByRole("img", { name: `${scam.high} rated High, ${scam.unclear} Unclear, ${scam.low} Low` });
  const real = page.getByRole("img", { name: `${legit.high} rated High, ${legit.unclear} Unclear, ${legit.low} Low` });
  await expect(scams.locator("i")).toHaveCount(scam.high + scam.unclear + scam.low);
  await expect(real.locator("i")).toHaveCount(legit.high + legit.unclear + legit.low);
});
