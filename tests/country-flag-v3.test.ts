import {describe,it,expect} from "vitest";
import {formatProcessingDays,formatVisaProcessingDays} from "@/lib/format";
import {readFileSync} from "node:fs";
describe("country identity V3",()=>{
 it("keeps Ghana in hours and other equal-day programmes singular",()=>{
 expect(formatVisaProcessingDays("GHA-VIS-STD",1,1,"en")).toBe("24 hours");expect(formatVisaProcessingDays("GHA-VIS-STD",1,1,"fr")).toBe("24 h");expect(formatVisaProcessingDays("GHA-VIS-STD",1,1,"ar")).toBe("24 ساعة");expect(formatProcessingDays(1,1,"en")).toBe("1 working day");expect(formatProcessingDays(2,2,"fr")).toBe("2 jours ouvrés");expect(formatProcessingDays(1,3,"en")).toBe("1–3 working days");expect(formatVisaProcessingDays("GHA-VIS-STD",2,3,"en")).toBe("2–3 working days");
 });
 it("renders the selected country in the picker",()=>{const src=readFileSync("src/app/portal/dashboard-interactions.tsx","utf8");expect(src).toContain("setChosenId(o.id)");expect(src).toContain("chosen?<CountryFlag iso={chosen.iso}");expect(src).toContain('setChosenId("")');});
});
