import { tokenize } from "./tokenize";

export type WarningId =
  | "gift-card-crypto" | "lookalike-link" | "short-link" | "threat"
  | "asks-secret" | "deposit-before-viewing" | "pay-for-job" | "moves-chat";
export type Warning = { id: WarningId; title: string; reason: string };

// `claims` is how a message says who it's from. `host` spots the name inside a web address.
const ORGANIZATIONS = [
  { claims: /\b(cra|canada revenue|revenue canada|ircc|government of canada|border services|service canada)\b/i,
    host: /(^|[.-])(canada[.-]ca|cra|ircc|cbsa|gckey)([.-]|$)|canada-?revenue|revenue-?canada/, sites: ["canada.ca", "gc.ca"] },
  { claims: /\bcanada ?post\b/i, host: /canada-?post/, sites: ["canadapost.ca", "canadapost-postescanada.ca"] },
  { claims: /\binterac\b/i, host: /interac(?!t)|e-?transfer/, sites: ["interac.ca"] },
  { claims: /\b(rbc|royal bank)\b/i, host: /(^|[.-])(my)?rbc|royalbank/,
    sites: ["rbc.com", "rbcroyalbank.com", "rbcdirectinvesting.com", "rbcinsurance.com", "avionrewards.com"] },
  { claims: /\btd\b/i, host: /(^|[.-])(my)?td([.-]|$)|tdcanadatrust|tdbank/, sites: ["td.com", "tdcanadatrust.com", "tdinsurance.com"] },
  { claims: /\bscotia(bank)?\b/i, host: /scotia/, sites: ["scotiabank.com", "scotiaitrade.com"] },
  { claims: /\bbmo\b/i, host: /(^|[.-])(my)?bmo([.-]|$)/, sites: ["bmo.com", "bmoinvestorline.com"] },
  { claims: /\bcibc\b/i, host: /cibc/, sites: ["cibc.com"] },
];
const OFFICIAL = ORGANIZATIONS.flatMap((o) => o.sites);
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "buff.ly", "rebrand.ly", "cutt.ly", "rb.gy", "t.ly", "shorturl.at"];
// Endings the word model doesn't treat as links, but imitation sites often use.
const OTHER_LINKS = /(?<![a-z0-9@.-])(?:[a-z0-9-]{1,63}\.){1,4}(?:shop|live|store|club|vip|icu|cc|biz|page|cloud|support|help|click|pw|buzz|space|website|world)(?![a-z0-9-])/gi;

const onSite = (host: string, sites: string[]) => sites.some((s) => host === s || host.endsWith(`.${s}`));

function parse(text: string): URL[] {
  let end = text.length;
  while (end > 0 && ").,!?;:'\"]".includes(text[end - 1])) end--;
  const link = text.slice(0, end);
  try {
    return [new URL(/^https?:/i.test(link) ? link : `http://${link}`)];
  } catch {
    return [];
  }
}

function links(clean: string): URL[] {
  const known = tokenize(clean).filter((t) => t.value === "urltoken").map((t) => clean.slice(t.start, t.end));
  return [...known, ...(clean.match(OTHER_LINKS) ?? [])].flatMap(parse);
}

/** The link's own address imitates an organization. */
const imitates = (url: URL) =>
  url.username !== "" || // http://canada.ca@other.com really opens other.com
  (!onSite(url.hostname, OFFICIAL) && ORGANIZATIONS.some((o) => o.host.test(url.hostname)));

/** The message opens with an organization's name, but links somewhere else. */
const strays = (url: URL, clean: string) =>
  !onSite(url.hostname, OFFICIAL) && ORGANIZATIONS.some((o) => o.claims.test(clean.slice(0, 40)));

const NEVER = /\b(never|won't|will not)\b/i;
const NEGATED = /\b(not|no one|don't|doesn't|isn't|cannot)\b/i;

/** True when one clause matches every pattern and isn't telling people *not* to do it. */
const asks = (clean: string, ...patterns: RegExp[]) =>
  clean
    .split(/[.!?]\s+|\n+|;|\b(?:just|but|instead)\b/i)
    .filter((part) => !NEVER.test(part))
    .flatMap((part) => (NEGATED.test(part) ? part.split(",").filter((clause) => !NEGATED.test(clause)) : [part]))
    .some((part) => patterns.every((p) => p.test(part)));

const CHECKS: (Warning & { found: (clean: string) => boolean })[] = [
  {
    id: "gift-card-crypto",
    title: "Asks for gift cards or cryptocurrency",
    reason: "Real organizations don't take payment this way, and the money is very hard to get back.",
    found: (c) => asks(c, /\b(buy|(?<!can )pay|purchase|send|accepts?|deposit|top up|worth|cost)\b/i,
      /\b(gift|prepaid|google play|steam|itunes)\b.{0,12}\bcards?\b|\b(bitcoin|btc|usdt|crypto|cryptocurrency)\b/i),
  },
  {
    id: "lookalike-link",
    title: "The link isn't the organization's real address",
    reason: "It uses a well-known name but opens a different website.",
    found: (c) => links(c).some((url) => imitates(url) || strays(url, c)),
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
    found: (c) => asks(c, /\b(send|reply|text|give|tell|enter|confirm|verify|validate|provide|share|fill in|sign in|need|write|have)\b.*\b(sin(?! letter)|social insurance number|password|pin|card number|one-time code|\d-digit code|bank code|security code|banking login|code (we|you))\b/i),
  },
  {
    id: "deposit-before-viewing",
    title: "Wants rental money before a viewing",
    reason: "See the place and meet the landlord before you pay anything.",
    found: (c) => !/\b(when you sign|(at|after) the viewing)\b/i.test(c) && /\b(deposit|e-?transfer|first and last|pay|send)\b/i.test(c) && [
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
      || /\b(job|position|hired|hiring|training|uniform|start date)\b/i.test(c) && asks(c, /\b((?<!the |your |hourly |weekly )pay|send|purchase)\b.{0,40}\$\s?\d/i),
  },
  {
    id: "moves-chat",
    title: "Moves you to WhatsApp or Telegram",
    reason: "Scammers move chats to private apps, where they're harder to report.",
    found: (c) => asks(c, /\b(whatsapp|telegram|wechat)\b/i, /\b(message|contact|add|text|join|chat|reach|held|me|us)\b/i),
  },
];

const STRAY: Warning = {
  id: "lookalike-link",
  title: "Check where the link goes",
  reason: "The message names a well-known organization, but the link opens another website. That can be genuine, so look the organization up yourself.",
};

export function findWarnings(clean: string): Warning[] {
  return CHECKS.filter((check) => check.found(clean)).map(({ id, title, reason }) =>
    id === "lookalike-link" && !links(clean).some(imitates) ? STRAY : { id, title, reason },
  );
}
