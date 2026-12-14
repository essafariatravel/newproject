import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CustomerEstimate } from "@/app/portal/tools/customer-estimate";
import { quote, priceText, maxServices } from "@/lib/travel-desk";

describe("printable estimate", () => {
  it.each(["fr","ar","en"] as const)("exposes only client fields and all line totals in %s", locale => {
    const entries = Array.from({length:maxServices}, (_, i) => ({
      label:"<Service> " + (i + 1), quantity:"2", sale:"6500,02", cost:"1543,45",
    }));
    const result = quote(entries)!;
    const render = (margin:number|null) => renderToStaticMarkup(createElement(CustomerEstimate,{
      locale, result: {...result, margin}, dates:{arrival:"2028-02-28",departure:"2028-03-01"},
    }));
    const html = render(result.margin);
    expect(html.match(/<li>/g)).toHaveLength(maxServices);
    expect(html).toContain("&lt;Service&gt; 20");
    expect(html).toContain(priceText(1300004,locale));
    expect(html).toContain(priceText(26000080,locale));
    expect(html).not.toContain(priceText(154345,locale));
    expect(html).toBe(render(null));
    expect(html).toContain(locale === "ar" ? 'dir="rtl"' : 'dir="ltr"');
  });
});
