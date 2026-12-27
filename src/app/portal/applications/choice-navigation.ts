export function nextChoice(key: string, active: number | null, selected: number, size: number) {
  if (!size) return null;
  if (key === "Home") return 0;
  if (key === "End") return size - 1;
  const delta = key === "PageDown" ? 5 : key === "PageUp" ? -5 : key === "ArrowDown" ? 1 : -1;
  return Math.min(size - 1, Math.max(0, active === null ? selected : active + delta));
}

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[أإآٱ]/g, "ا");
}

export function typeaheadChoice(options: readonly {label: string}[], active: number, prefix: string, char: string) {
  const letter = fold(char);
  const text = fold(prefix) === letter ? letter : fold(prefix) + letter;
  const start = text === letter ? active + 1 : active;
  for (let i = 0; i < options.length; i++) {
    const index = (start + i) % options.length;
    if (fold(options[index]!.label).startsWith(text)) return {index, text};
  }
  return null;
}
