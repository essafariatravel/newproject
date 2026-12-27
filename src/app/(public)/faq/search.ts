export interface PublicQuestion {
  question: string;
  answer: string;
  anchor?: string;
  action?: { href: string; label: string };
}

function normalize(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/[\p{M}ـ]/gu, "").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Search the visible text only. Queries stay on this page.
export function matchQuestions(items: PublicQuestion[], query: string) {
  const input = normalize(query);
  if (!input) return items;
  const words = input.split(" ");
  return items.filter(({ question, answer, action }) => {
    const text = normalize(`${question} ${answer} ${action?.label ?? ""}`);
    return words.every(word => text.includes(word));
  });
}
