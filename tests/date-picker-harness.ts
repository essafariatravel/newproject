import type { ReactElement } from "react";
import { afterAll, beforeAll, expect, vi } from "vitest";
import type { DatePickerProps } from "@/components/date-picker";

type Element = ReactElement<Record<string, unknown>>;
export function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}

// Local hook storage for the existing Node test runner. Drive the rendered
// controls and inspect the next render without depending on hook positions.
let DatePicker: typeof import("@/components/date-picker").DatePicker;
let states: unknown[];
let refs: { current: unknown }[];
let effects: (() => unknown)[];
let cursor: number;
let refCursor: number;

export function installPickerHarness() {
  beforeAll(async () => {
    vi.resetModules();
    vi.doMock("react", async () => ({
      ...await vi.importActual<typeof import("react")>("react"),
      useMemo: (factory: () => unknown) => factory(),
      useEffect: (effect: () => unknown) => effects.push(effect),
      useRef(initial: unknown) {
        const index = refCursor++;
        return refs[index] ??= { current: initial };
      },
      useState(initial: unknown) {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
        return [states[index], (update: unknown) => {
          states[index] = typeof update === "function" ? update(states[index]) : update;
        }];
      },
    }));
    ({ DatePicker } = await import("@/components/date-picker"));
  });
  afterAll(() => {
    vi.doUnmock("react");
    vi.resetModules();
    vi.unstubAllGlobals();
  });
}

export function picker(extra: Partial<DatePickerProps> = {}) {
  states = [];
  refs = [];
  const props = { name: "date", defaultValue: "2026-10-07", ...extra };
  function render() {
    cursor = refCursor = 0;
    effects = [];
    return DatePicker(props);
  }
  let tree = render();
  function nodes() { return elements(tree); }
  function find(attribute: string, value: unknown) {
    const element = nodes().find(item => item.props[attribute] === value);
    if (!element) throw new Error(`Missing picker control ${attribute}=${String(value)}`);
    return element.props;
  }
  function click(attribute: string, value: unknown) {
    const control = find(attribute, value);
    expect(control.disabled).not.toBe(true);
    (control.onClick as () => void)();
    tree = render();
  }
  function key(name: string) {
    const event = { key: name, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    (find("role", "grid").onKeyDown as (e: unknown) => void)(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    tree = render();
  }
  function type(value: string) {
    (find("type", "text").onChange as (e: unknown) => void)({ target: { value } });
    tree = render();
  }
  return {
    tree: () => tree, nodes, find, click, key, type,
    open: () => click("aria-haspopup", "dialog"),
    press: (label: string) => click("aria-label", label),
    runEffects: () => effects.forEach(effect => effect()),
  };
}
