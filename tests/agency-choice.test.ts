import { describe, expect, it } from "vitest";
import { nextChoice, typeaheadChoice } from "../src/app/portal/applications/choice-navigation";

describe("Agency filter keyboard navigation", () => {
  it("opens on the committed value without changing it", () => {
    expect(nextChoice("ArrowDown", null, 3, 6)).toBe(3);
    expect(nextChoice("ArrowUp", null, 3, 6)).toBe(3);
    expect(nextChoice("ArrowDown", null, 0, 0)).toBeNull();
  });
  it("keeps paging, arrows and jumps inside the list", () => {
    expect(nextChoice("ArrowDown", 3, 2, 4)).toBe(3);
    expect(nextChoice("ArrowUp", 0, 2, 4)).toBe(0);
    expect(nextChoice("PageDown", 2, 1, 11)).toBe(7);
    expect(nextChoice("PageUp", 4, 0, 11)).toBe(0);
    expect(nextChoice("Home", 3, 1, 6)).toBe(0);
    expect(nextChoice("End", 1, 1, 6)).toBe(5);
  });
  const options = ["Toutes les destinations","Égypte","Espagne","Chine","Chypre","إيطاليا"].map(label=>({label}));
  it("matches typed prefixes, accents and Arabic diacritics", () => {
    expect(typeaheadChoice(options, 0, "", "e")).toEqual({index:1,text:"e"});
    expect(typeaheadChoice(options, 1, "e", "s")).toEqual({index:2,text:"es"});
    expect(typeaheadChoice(options, 3, "ch", "y")).toEqual({index:4,text:"chy"});
    expect(typeaheadChoice(options, 0, "", "ا")?.index).toBe(5);
  });
  it("cycles by initial and leaves an unknown label unselected", () => {
    expect(typeaheadChoice(options, 1, "e", "É")?.index).toBe(2);
    expect(typeaheadChoice(options, 2, "e", "e")?.index).toBe(1);
    expect(typeaheadChoice(options, 0, "", "z")).toBeNull();
    expect(typeaheadChoice([], 0, "", "e")).toBeNull();
  });
});
