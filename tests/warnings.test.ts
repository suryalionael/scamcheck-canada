import { describe, expect, test } from "vitest";
import { cleanText } from "../src/lib/tokenize";
import { findWarnings } from "../src/lib/warnings";

const ids = (text: string) => findWarnings(cleanText(text)).map((w) => w.id);

describe.each([
  ["gift-card-crypto", "Pay the balance with Apple gift cards", "Your gift card order has shipped"],
  ["lookalike-link", "CRA: http://canada.ca.refund-claim.com", "CRA: https://www.canada.ca/en/revenue-agency.html"],
  ["short-link", "Track it: bit.ly/3xYz", "Track it: canadapost.ca/track"],
  ["threat", "A warrant will be issued for your arrest", "Police made an arrest downtown"],
  ["asks-secret", "Reply with your SIN and password", "Never share your password with anyone"],
  ["deposit-before-viewing", "I'm abroad, send the deposit and I'll mail the keys", "Deposit is due when you sign, after the viewing"],
  ["pay-for-job", "Deposit the cheque and send back the rest", "Your pay is deposited every second Friday"],
  ["moves-chat", "Message our hiring manager on WhatsApp", "Meet me at the library"],
])("%s", (id, scam, fine) => {
  test("triggers", () => expect(ids(scam)).toContain(id));
  test("stays quiet", () => expect(ids(fine)).not.toContain(id));
});

test("only the lookalike link counts when a real one is beside it", () => {
  expect(ids("See https://www.canada.ca/taxes or http://canada.ca.refund-claim.com")).toEqual(["lookalike-link"]);
  expect(ids("CRA notice. Read https://www.canada.ca/taxes")).toEqual([]);
});

test.each([
  ["a login name placed before the real address", "http://canada.ca@evil.com/refund"],
  ["a name in the address with no mention in the text", "Pay here: http://canadapost-fee.example"],
  ["capital letters", "HTTP://CANADA.CA.REFUND.EXAMPLE"],
])("lookalike: %s", (_, text) => expect(ids(text)).toContain("lookalike-link"));

test.each([
  "Read https://www.rbcroyalbank.com/student.",
  "Open https://etransfer.interac.ca/request)",
  "The link canada.ca/taxes, then sign in",
  "http://[broken",
])("not a lookalike: %s", (text) => expect(ids(text)).not.toContain("lookalike-link"));

test.each([
  "Do not share this code with anyone, including bank employees.",
  "We will never ask for your password or PIN.",
  "Bring your SIN letter to the appointment.",
  "Your verification code is 604418.",
])("not a request for secrets: %s", (text) => expect(ids(text)).not.toContain("asks-secret"));

test("each sign appears once, in a fixed order, with a reason", () => {
  const found = findWarnings("Join WhatsApp. Pay with gift cards. Buy gift cards and send the codes. Telegram me.");
  expect(found.map((w) => w.id)).toEqual(["gift-card-crypto", "moves-chat"]);
  expect(found.every((w) => w.title && w.reason)).toBe(true);
});

test("an ordinary chat message has none", () => {
  expect(ids("did you get home ok? dinner was fun, talk tomorrow")).toEqual([]);
});

test.each([
  ["https://tdcanadatrust-login.com/verify"], ["https://myrbc-login.com"], ["https://canadarevenue-refund.com"],
  ["cra-refund.shop"], ["canada-post.live/pay"],
])("imitation address with no mention of the name: %s", (link) => {
  expect(ids(`Please confirm your details at ${link} today`)).toContain("lookalike-link");
});

test.each([
  "TD Insurance: your policy documents are ready at https://www.tdinsurance.com",
  "BMO: see your account at https://www.bmoinvestorline.com",
  "RBC: your points are ready at https://www.avionrewards.com",
])("the organization's other real sites are fine: %s", (text) => expect(ids(text)).toEqual([]));

test("naming an organization beside another site gets softer wording than an imitation", () => {
  const [named] = findWarnings("CRA scams are common. Read more at https://www.yorku.ca/safety");
  const [imitation] = findWarnings("CRA: http://cra-refund.example");
  expect(named.title).toBe("Check where the link goes");
  expect(named.reason).toContain("can be genuine");
  expect(imitation.title).toBe("The link isn't the organization's real address");
});

test.each([
  ["gift-card-crypto", "Don't tell the store why you need them, just buy the gift cards and send me the codes"],
  ["asks-secret", "If this was not you, reply with the one-time code we just sent you"],
])("an unrelated don't or not doesn't hide %s", (id, text) => expect(ids(text)).toContain(id));

test.each([
  "We will never call, text or email you to ask for your password or PIN.",
  "Never share your password, PIN or one-time code.",
  "The position is part time. The pay is $18.50 an hour.",
  "You can pay with a gift card at checkout.",
  "I can hold the room for you until Friday. You pay the deposit when you sign the lease.",
])("no warning for: %s", (text) => expect(ids(text)).toEqual([]));

test("works in browsers without URL.canParse", () => {
  const original = URL.canParse;
  // @ts-expect-error older browsers don't have it
  URL.canParse = undefined;
  try { expect(ids("Track it: bit.ly/3xYz")).toContain("short-link"); }
  finally { URL.canParse = original; }
});

test("a link followed by thousands of dots stays fast", () => {
  const start = performance.now();
  findWarnings(`http://a.com/${".".repeat(45_000)}x`);
  expect(performance.now() - start).toBeLessThan(200);
});
