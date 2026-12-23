import { tokenize } from "./tokenize";

export type WarningId =
  | "gift-card-crypto" | "lookalike-link" | "short-link" | "threat"
  | "asks-secret" | "deposit-before-viewing" | "pay-for-job" | "moves-chat";
export type Warning = { id: WarningId; title: string; reason: string };

// `claims` is how a message says who it's from. `host` spots the name inside a web address.
const ORGANISATIONS = [
  { claims: /\b(cra|canada revenue|revenue canada|ircc|government of canada|border services|service canada)\b/i,
    host: /(^|[.-])(canada[.-]ca|cra|ircc|cbsa|gckey)([.-]|$)/, sites: ["canada.ca", "gc.ca"] },
  { claims: /\bcanada ?post\b/i, host: /canada-?post/, sites: ["canadapost.ca", "canadapost-postescanada.ca"] },
  { claims: /\binterac\b/i, host: /interac|e-?transfer/, sites: ["interac.ca"] },
  { claims: /\b(rbc|royal bank)\b/i, host: /(^|[.-])rbc|royalbank/, sites: ["rbc.com", "rbcroyalbank.com"] },
  { claims: /\btd\b/i, host: /(^|[.-])td([.-]|$)/, sites: ["td.com"] },
  { claims: /\bscotia(bank)?\b/i, host: /scotia/, sites: ["scotiabank.com"] },
  { claims: /\bbmo\b/i, host: /(^|[.-])bmo([.-]|$)/, sites: ["bmo.com"] },
  { claims: /\bcibc\b/i, host: /cibc/, sites: ["cibc.com"] },
];
const OFFICIAL = ORGANISATIONS.flatMap((o) => o.sites);
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "buff.ly", "rebrand.ly", "cutt.ly", "rb.gy", "t.ly", "shorturl.at"];

const onSite = (host: string, sites: string[]) => sites.some((s) => host === s || host.endsWith(`.${s}`));

function links(clean: string): URL[] {
  return tokenize(clean).filter((t) => t.value === "urltoken").flatMap((t) => {
    const text = clean.slice(t.start, t.end).replace(/[).,!?;:'\]]+$/, "");
    const url = /^https?:/i.test(text) ? text : `http://${text}`;
    return URL.canParse(url) ? [new URL(url)] : [];
  });
}

function isLookalike(url: URL, clean: string): boolean {
  if (url.username) return true; // http://canada.ca@other.com really opens other.com
  if (onSite(url.hostname, OFFICIAL)) return false;
  const opening = clean.slice(0, 40);
  return ORGANISATIONS.some((o) => o.host.test(url.hostname) || o.claims.test(opening));
}

const NEGATED = /\b(never|not|no one|won't|don't|doesn't|isn't|cannot)\b/i;
const asks = (clean: string, ...patterns: RegExp[]) =>
  clean.split(/[.!?]\s+|\n+/).some((s) => !NEGATED.test(s) && patterns.every((p) => p.test(s)));

const CHECKS: (Warning & { found: (clean: string) => boolean })[] = [
  {
    id: "gift-card-crypto",
    title: "Asks for gift cards or cryptocurrency",
    reason: "Real organizations don't take payment this way, and the money is very hard to get back.",
    found: (c) => asks(c, /\b(buy|pay|purchase|send|accepts?|deposit|top up|worth|cost|with)\b/i,
      /\b(gift|prepaid|google play|steam|itunes)\b.{0,12}\bcards?\b|\b(bitcoin|btc|usdt|crypto|cryptocurrency)\b/i),
  },
  {
    id: "lookalike-link",
    title: "The link isn't the organization's real address",
    reason: "It uses a well-known name but opens a different website.",
    found: (c) => links(c).some((url) => isLookalike(url, c)),
  },
  {
    id: "short-link",
    title: "Uses a shortened link",
    reason: "Short links hide where they really go.",
    found: (c) => links(c).some((url) => onSite(url.hostname, SHORTENERS)),
  },
  {
    id: "threat",
    title: "Threatens you",
    reason: "Scammers use arrest, deportation or a closed account to rush you.",
    found: (c) => [
      /\bwarrant\b.{0,30}\b(arrest|issued|name)\b/i,
      /\b(avoid|stop|face|risk)\b.{0,25}\b(arrest|deportation|court|eviction|suspension|closure)\b/i,
      /\byou (will|could|may) be (arrested|deported)\b/i,
      /\blegal action\b|\bpolice will\b/i,
      /\byour (\w+ ){0,3}(account|access|licence|visa|status|number|card|email)\b.{0,40}\b(suspended|locked|closed|deleted|cancelled|deactivated)\b/i,
    ].some((p) => p.test(c)),
  },
  {
    id: "asks-secret",
    title: "Asks for private information",
    reason: "Don't send a SIN, password, PIN or one-time code to someone who contacts you.",
    found: (c) => asks(c, /\b(send|reply|text|give|tell|enter|confirm|verify|validate|provide|share|fill in|sign in|need|write|have)\b.*\b(sin(?! letter)|social insurance number|password|pin|card number|one-time code|\d-digit code|bank code|security code|banking login|code (we|you) just)\b/i),
  },
  {
    id: "deposit-before-viewing",
    title: "Wants rental money before a viewing",
    reason: "See the place and meet the landlord before you pay anything.",
    found: (c) => /\b(deposit|e-?transfer|first and last|pay|send)\b/i.test(c) && [
      /\b(mail|courier|send)\b.{0,20}\bkeys?\b|\bkeys arrive\b/i,
      /\b(can't|cannot|can not) (show|do a showing)\b|\bno (viewings?|visits)\b|\bviewings are not possible\b/i,
      /\b(see|view)\b.{0,30}\bafter\b.{0,20}\b(deposit|pay)\b/i,
      /\b(share|know) the address\b.{0,20}\b(when|after)\b/i,
      /\bholds? (it|the (room|unit|apartment))\b/i,
    ].some((p) => p.test(c)),
  },
  {
    id: "pay-for-job",
    title: "Asks you to pay for a job or pass money along",
    reason: "Real employers don't charge you to start. A cheque can bounce after you've sent the money on.",
    found: (c) => asks(c, /\b(send|forward|return|transfer)\b.{0,40}\b(rest|extra|difference|back)\b/i) && /\bcheque\b/i.test(c)
      || /\b(job|position|hired|hiring|training|uniform|start date)\b/i.test(c) && asks(c, /\b(pay|send|purchase)\b.{0,40}\$\s?\d/i),
  },
  {
    id: "moves-chat",
    title: "Moves you to WhatsApp or Telegram",
    reason: "Scammers move chats to private apps, where they're harder to report.",
    found: (c) => asks(c, /\b(whatsapp|telegram|wechat)\b/i, /\b(message|contact|add|text|join|chat|reach|held|me|us)\b/i),
  },
];

export function findWarnings(clean: string): Warning[] {
  return CHECKS.filter((check) => check.found(clean)).map(({ id, title, reason }) => ({ id, title, reason }));
}
