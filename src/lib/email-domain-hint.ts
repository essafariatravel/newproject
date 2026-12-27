/** Local-only hints for common typos. Never look up a mailbox or replace user input silently. */
const domainSuggestions = new Map([
  ["gmai.com", "gmail.com"], ["gmial.com", "gmail.com"], ["gmail.con", "gmail.com"],
  ["hotnail.com", "hotmail.com"], ["hotmail.con", "hotmail.com"],
  ["outlok.com", "outlook.com"], ["outlook.con", "outlook.com"],
  ["yaho.com", "yahoo.com"], ["yahoo.con", "yahoo.com"],
]);

export function suggestedAddress(value: string) {
  const email = value.trim();
  const at = email.indexOf("@");
  if (at <= 0 || at > 64 || /\s/.test(email)) return;
  const domain = domainSuggestions.get(email.slice(at + 1).toLowerCase());
  const candidate = domain && email.slice(0, at + 1) + domain;
  if (candidate && candidate.length <= 254) return candidate;
}
