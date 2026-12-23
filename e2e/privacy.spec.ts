import { expect, test } from "@playwright/test";

test("checking a message sends and stores nothing", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  await page.goto("/", { waitUntil: "networkidle" });
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.getByLabel("Suspicious message").fill("claim your refund today at http://refund.example or call 416-555-0100");
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.getByRole("region", { name: "Result" })).toBeVisible();
  await page.waitForTimeout(300);
  expect(requests).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(problems).toEqual([]);
});

test("the policy stops the page sending data", async ({ page }) => {
  const response = await page.goto("/");
  expect(response!.headers()["content-security-policy"]).toContain("connect-src 'none'");
  const sent = await page.evaluate(() => fetch("/favicon.svg").then(() => true, () => false));
  expect(sent).toBe(false);
});
