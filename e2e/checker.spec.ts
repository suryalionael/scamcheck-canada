import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => { await page.goto("/"); });
const box = "Suspicious message";

test("an example shows the score, marked words, warning signs and next steps", async ({ page }) => {
  await page.getByRole("button", { name: "CRA refund" }).click();
  const result = page.getByRole("region", { name: "Result" });
  await expect(result.getByRole("heading", { name: "High risk" })).toBeVisible();
  await expect(result.getByText(/^\d+ out of 100$/)).toBeVisible();
  await expect(result.locator("mark").first()).toBeVisible();
  await expect(result.getByText("The link isn't the organization's real address")).toBeVisible();
  await expect(result.getByRole("listitem").filter({ hasText: "7726" })).toContainText("7726. Report it to");
  await expect(result.getByRole("link", { name: /Report it to the Canadian Anti-Fraud Centre/ })).toHaveAttribute("href", "https://reportcyberandfraud.canada.ca/");
});

test("the legitimate example is not high risk", async ({ page }) => {
  await page.getByRole("button", { name: "Real landlord" }).click();
  await expect(page.getByRole("heading", { name: "Low risk score" })).toBeVisible();
  await expect(page.getByText("This doesn't prove the message is genuine.")).toBeVisible();
});

test("pasted code is shown as text and never runs", async ({ page }) => {
  const code = `<img src=x onerror="window.hit=1"> claim your refund today from the bank`;
  await page.getByLabel(box).fill(code);
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByTestId("message")).toContainText("<img src=x onerror=");
  expect(await page.getByTestId("message").locator("img").count()).toBe(0);
  expect(await page.evaluate(() => (window as any).hit)).toBeUndefined();
});

test("a very long email is checked within a second", async ({ page }) => {
  await page.getByLabel(box).fill("claim your refund today at http://a.example/x and send the deposit. ".repeat(750));
  const ms = await page.evaluate(async () => {
    const start = performance.now();
    document.querySelector<HTMLButtonElement>("[data-check]")!.click();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
    return performance.now() - start;
  });
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
  expect(ms).toBeLessThan(1000);
});

test("editing the message removes the old result", async ({ page }) => {
  await page.getByRole("button", { name: "Fake job" }).click();
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
  await page.getByRole("button", { name: "Edit message" }).click();
  await expect(page.getByRole("region", { name: "Result" })).toBeHidden();
  await expect(page.getByLabel(box)).toBeFocused();
  await expect(page.getByLabel(box)).toHaveValue(/^Congratulations! You are hired/);
});

test("an empty box asks for a message", async ({ page }) => {
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByText("Paste a message first.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Result" })).toBeHidden();
});

test("too little text shows no score", async ({ page }) => {
  await page.getByLabel(box).fill("ok");
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByRole("heading", { name: "Not enough to judge" })).toBeVisible();
  await expect(page.getByText("out of 100")).toBeHidden();
});

test("a warning sign still shows when the score is low or missing", async ({ page }) => {
  await page.getByLabel(box).fill("bit.ly/3xYz");
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByText("Uses a shortened link")).toBeVisible();
  await expect(page.getByText("Don't reply, open links or call numbers in the message.")).toBeVisible();
});

test("works by keyboard, moves to the result and leaves the address alone", async ({ page }) => {
  const url = page.url();
  await page.getByLabel(box).focus();
  await page.keyboard.type("claim your refund today from the bank");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#result-title")).toBeFocused();
  expect(page.url()).toBe(url);
});

test("has no sideways scrolling, even with a very long link", async ({ page }) => {
  await page.getByLabel(box).fill(`claim your refund today http://${"a".repeat(300)}.example`);
  await page.getByRole("button", { name: "Check message" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("has no accessibility problems before or after checking", async ({ page }) => {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Rental deposit" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a long message without a clear answer says so and shows no score", async ({ page }) => {
  await page.getByLabel(box).fill("Hello and welcome back to campus. We hope you had a good break. See you at lunch on Monday. ".repeat(8));
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByRole("heading", { name: "Too long to judge" })).toBeVisible();
  await expect(page.getByText("out of 100")).toBeHidden();
});

test("the answer takes the place of the form, so the message shows only once", async ({ page }) => {
  await page.getByRole("button", { name: "CRA refund" }).click();
  await expect(page.getByLabel(box)).toBeHidden();
  await expect(page.getByTestId("message")).toBeInViewport();
  await expect(page.locator("#result-title")).toBeInViewport();
});

test("checking another message starts with an empty box", async ({ page }) => {
  await page.getByRole("button", { name: "CRA refund" }).click();
  await page.getByRole("button", { name: "Check another message" }).click();
  await expect(page.getByLabel(box)).toBeFocused();
  await expect(page.getByLabel(box)).toHaveValue("");
  await expect(page.getByRole("region", { name: "Result" })).toBeHidden();
});

test("the paste button fills the box", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => navigator.clipboard.writeText("claim your refund today"));
  await page.getByRole("button", { name: "Paste" }).click();
  await expect(page.getByLabel(box)).toHaveValue("claim your refund today");
});

test("a blocked paste explains what to do instead", async ({ page }) => {
  await page.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new Error("blocked")); });
  await page.getByRole("button", { name: "Paste" }).click();
  await expect(page.getByText("Your browser didn't allow that. Paste into the box yourself.")).toBeVisible();
  await expect(page.getByLabel(box)).toBeFocused();
});

test("help for people who already sent money shows before any check", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Already sent money or details?" })).toBeVisible();
});

for (const [example, band] of [["CRA refund", "high"], ["Real landlord", "low"]]) {
  test(`has no accessibility problems on a ${band} result`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: example }).click();
    await expect(page.locator("body")).toHaveAttribute("data-band", band);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
