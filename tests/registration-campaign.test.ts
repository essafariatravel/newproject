import { test } from "vitest";
import assert from "node:assert/strict";
import {
  registrationCampaignCode,
  registrationCampaignMetadata,
  singleCampaignCode,
} from "../src/lib/registration-campaign";

for (const channel of ["fb", "ig", "wa", "email"]) {
  for (const creativeLocale of ["fr", "ar"]) {
    const code = `dz01-${channel}-${creativeLocale}-v1`;
    test(`Public code ${code} survives language switch and server submission`, () => {
      const url = new URL("https://example.invalid/agency/register");
      url.searchParams.set("lang", creativeLocale);
      url.searchParams.set("vos", code);
      const chosen = registrationCampaignCode(url.searchParams.get("vos"));
      assert.equal(chosen, code);
      url.searchParams.set("lang", creativeLocale === "ar" ? "fr" : "ar");
      const carried = singleCampaignCode(url.searchParams.getAll("vos"));
      assert.equal(carried, code);
      const form = new FormData();
      form.set("vos", carried);
      const submitted = singleCampaignCode(form.getAll("vos"));
      assert.deepEqual(registrationCampaignMetadata(submitted), {
        registrationCampaign: {
          campaign: "VOS-DZ-INSCRIPTION-01", channel, creativeLocale,
          version: "v1", evidence: "link_declared",
        },
      });
    });
  }
}

const invalid: unknown[] = [
  undefined, null, true, 12, {}, [], ["dz01-fb-fr-v1"], "", " ",
  "dz01-fb-fr-v1 ", " dz01-fb-fr-v1", "dz01-fb-fr-v1\n", "dz01-fb-fr-v1\0",
  "DZ01-FB-FR-V1", "dz01-fb-en-v1", "dz01-fb-fr-v2", "dz02-fb-fr-v1",
  "dz01-sms-fr-v1", "constructor", "__proto__", "a".repeat(48),
  "private@example.invalid", "dz01-fb-fr-v1&ref=x", "x".repeat(512),
];
invalid.forEach((input, index) => {
  test(`Invalid input ${index} is ignored, including at persistence`, () => {
    assert.equal(registrationCampaignCode(input), undefined);
    assert.equal(singleCampaignCode([input]), undefined);
    assert.deepEqual(registrationCampaignMetadata(input), {});
  });
});

test("Repeated or missing values have no attribution even if the first looks valid", () => {
  assert.equal(singleCampaignCode([]), undefined);
  const form = new FormData();
  form.append("vos", "dz01-fb-fr-v1");
  form.append("vos", "dz01-fb-fr-v1");
  assert.equal(singleCampaignCode(form.getAll("vos")), undefined);
  const params = new URLSearchParams("vos=dz01-ig-ar-v1&vos=dz01-fb-ar-v1");
  assert.equal(singleCampaignCode(params.getAll("vos")), undefined);
});

test("A file, referral field or UTM field is never used as a campaign", () => {
  const form = new FormData();
  form.set("vos", new Blob(["dz01-fb-fr-v1"]));
  form.set("ref", "a".repeat(48));
  form.set("utm_campaign", "dz01-ig-ar-v1");
  assert.equal(singleCampaignCode(form.getAll("vos")), undefined);
  form.delete("vos");
  assert.deepEqual(registrationCampaignMetadata(singleCampaignCode(form.getAll("vos"))), {});
});

test("Caller mutation cannot modify the registry or alter existing consent fields", () => {
  const original = registrationCampaignMetadata("dz01-email-ar-v1");
  assert.ok(original.registrationCampaign);
  original.registrationCampaign.channel = "changed";
  const actual = registrationCampaignMetadata("dz01-email-ar-v1");
  assert.equal(actual.registrationCampaign?.channel, "email");
  assert.deepEqual(Object.keys(actual), ["registrationCampaign"]);
  assert.deepEqual({ locale: "fr", ...registrationCampaignMetadata(undefined) }, { locale: "fr" });
});
