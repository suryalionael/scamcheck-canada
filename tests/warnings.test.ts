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
