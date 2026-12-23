import trained from "../data/model.json";
import { scoreMessage, type Band, type Model, type Result } from "./score";
import { findWarnings, type Warning } from "./warnings";

const model = trained as unknown as Model;

const TITLES: Record<Band, string> = {
  high: "High risk",
  unclear: "Unclear",
  low: "Low risk score",
  "not-enough": "Not enough to judge",
  "too-long": "Too long to judge",
};
const ADVICE: Record<Band, string> = {
  high: "The words here look a lot like known scams. Some genuine messages score High too, so check with the sender another way before you act.",
  unclear: "The score can't settle this one. Check with the sender another way before you act.",
  low: "This doesn't prove the message is genuine. If it asks for money or information, check with the sender another way.",
  "not-enough": "Paste the whole message, in English if you can.",
  "too-long": "The score isn't reliable for a message this long. Paste only the part that asks you to do something, and check with the sender another way.",
};
const LONG = " This is a long message, so the score is less reliable.";
const LOW_WITH_WARNING = "The score is low, but this message has warning signs. Check with the sender another way.";

const EXAMPLES: Record<string, string> = {
  cra: "CRA NOTICE: Your tax refund of $486.20 is on hold. Confirm your bank details within 24 hours to receive your deposit: http://canada.ca.refund-claim.example",
  job: "Congratulations! You are hired as our remote assistant at $35 an hour. We will mail you a cheque for office supplies. Deposit it, keep $300 and send back the rest by e-Transfer today.",
  rental: "The apartment is still available but I moved overseas for work, so I can't show it. Send the $1,200 deposit by e-Transfer today and I will mail the keys to you.",
  real: "Hi Sam, thanks for coming to the viewing on Saturday. The unit is yours if you want it. We can sign the lease at the office on Monday at 5, and first and last month's rent is due then.",
};

/** Builds the message from plain text pieces, so pasted code can never run. */
function markedMessage({ clean, highlights }: Result): DocumentFragment {
  const out = document.createDocumentFragment();
  let at = 0;
  for (const { start, end, strength } of highlights) {
    const mark = document.createElement("mark");
    mark.textContent = clean.slice(start, end);
    if (strength >= 0.7) mark.className = "strong";
    out.append(clean.slice(at, start), mark);
    at = end;
  }
  out.append(clean.slice(at));
  return out;
}

function warningItem({ title, reason }: Warning): HTMLLIElement {
  const item = document.createElement("li");
  const name = document.createElement("strong");
  name.textContent = title;
  item.append(name, ` ${reason}`);
  return item;
}

export function mountChecker(root: HTMLElement): void {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const input = find<HTMLTextAreaElement>("#message");
  const problem = find("#problem");
  const compose = find("[data-compose]");
  const result = find("[data-result]");
  const title = find("#result-title");

  function edit() {
    result.hidden = true;
    compose.hidden = false;
    delete root.dataset.band;
    problem.textContent = "";
    input.focus();
  }

  async function paste() {
    problem.textContent = "";
    try {
      input.value = await navigator.clipboard.readText();
    } catch {
      problem.textContent = "Your browser didn't allow that. Paste into the box yourself.";
    }
    input.focus();
  }

  function check() {
    problem.textContent = "";
    if (!input.value.trim()) {
      problem.textContent = "Paste a message first.";
      input.focus();
      return;
    }
    const scored = scoreMessage(input.value, model);
    const warnings = findWarnings(scored.clean);

    root.dataset.band = scored.band;
    title.textContent = TITLES[scored.band];
    find("[data-advice]").textContent = scored.band === "low" && warnings.length ? LOW_WITH_WARNING : ADVICE[scored.band];
    if (scored.long && scored.score !== null) find("[data-advice]").append(LONG);
    find("[data-scored]").hidden = scored.score === null;
    find("[data-score]").textContent = `${scored.score} out of 100`;
    find("[data-needle]").style.left = `${scored.score ?? 0}%`;

    find("[data-warnings]").hidden = warnings.length === 0;
    find(".warnings").replaceChildren(...warnings.map(warningItem));
    find("[data-message]").replaceChildren(markedMessage(scored));
    find("[data-key]").hidden = scored.highlights.length === 0;
    find("[data-caution]").hidden = scored.band !== "high" && warnings.length === 0;

    compose.hidden = true;
    result.hidden = false;
    title.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  find("[data-check]").addEventListener("click", check);
  find("[data-edit]").addEventListener("click", edit);
  find("[data-another]").addEventListener("click", () => {
    input.value = "";
    edit();
  });
  find("[data-paste]").addEventListener("click", paste);
  find("[data-paste]").hidden = !navigator.clipboard?.readText;
  input.addEventListener("input", () => { problem.textContent = ""; });
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-example]")) {
    button.addEventListener("click", () => {
      input.value = EXAMPLES[button.dataset.example!];
      check();
    });
  }
  for (const button of root.querySelectorAll("button")) button.disabled = false;
  find("[data-loading]").remove();
}
