// Visual and interaction checks on a locally served build with Turnstile enabled.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const engine = process.env.LOGIN_QA_BROWSER || "chromium";
assert.ok(["chromium", "firefox", "webkit"].includes(engine), "Unknown login QA browser");
const launcher = require(process.env.PLAYWRIGHT_MODULE || "playwright")[engine];

const origin = new URL(process.env.LOGIN_QA_URL || "http://127.0.0.1:4338");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname));
const folder = path.resolve(".screenshots", "qa");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dimensions = { desktop: [1440, 900], mobile: [390, 844] };
const titles = { fr: "Bienvenue à bord.", en: "Welcome aboard.", ar: "مرحباً بعودتكم." };

async function checkView(page, locale, size) {
  const [width, height] = dimensions[size];
  await page.setViewportSize({ width, height });
  const response = await page.goto(new URL("/login?lang=" + locale, origin).href);
  assert.equal(response.status(), 200);
  const screen = page.locator(".premium-login");
  await page.getByRole("heading", { level: 1, name: titles[locale] }).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll(".premium-login img")].map(img => img.decode()));
    await Promise.all(document.getAnimations()
      .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
      .map(animation => animation.finished.catch(() => {})));
  });
  const geometry = await screen.evaluate(root => {
    const box = selector => root.querySelector(selector).getBoundingClientRect();
    return {
      language: root.lang,
      direction: getComputedStyle(root).direction,
      background: getComputedStyle(root).backgroundColor,
      wordmark: box(".login-brand .essafaria-wordmark").width,
      signature: root.querySelector(".login-brand .signature-product").textContent,
      windowPhoto: new URL(root.querySelector(".login-window img").currentSrc).pathname,
      photoTransform: getComputedStyle(root.querySelector(".login-window img")).transform,
      blind: new DOMMatrixReadOnly(getComputedStyle(root.querySelector(".login-shade")).transform).m42,
      emailDirection: getComputedStyle(root.querySelector("#email")).direction,
      windowLeft: box(".login-window").x,
      titleLeft: box("h1").x,
      titleTop: box("h1").top,
      formTop: box(".login-form").top,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  assert.equal(geometry.language, locale);
  assert.equal(geometry.direction, locale === "ar" ? "rtl" : "ltr");
  assert.equal(geometry.emailDirection, "ltr");
  assert.equal(geometry.background, "rgb(255, 255, 255)");
  assert.ok(geometry.wordmark > 70 && geometry.wordmark < 180);
  assert.equal(geometry.signature, "Visa OS");
  assert.equal(geometry.windowPhoto, "/images/login/approved-window.webp");
  assert.equal(geometry.photoTransform, "none");
  assert.equal(geometry.blind, -38);
  assert.equal(geometry.overflow, 0);
  assert.ok(geometry.titleTop < geometry.formTop);
  assert.equal(geometry.windowLeft < geometry.titleLeft, size === "desktop" ? locale !== "ar" : locale === "ar");
  assert.equal(await screen.locator(".login-verification input[name='cf-turnstile-response']").count(), 1);
  assert.equal(await page.locator(".premium-public-header").isVisible(), false);
  assert.equal(await screen.locator(".login-register a").getAttribute("href"), "/agency/register?lang=" + locale);
  assert.equal(await screen.locator(".login-recovery a").getAttribute("href"), "/forgot-password?lang=" + locale);
  const capture = path.join(folder, stamp + "-login-" + size + "-" + locale + ".png");
  await page.screenshot({ path: capture, fullPage: true, animations: "disabled" });
  return path.basename(capture);
}

// No registration is submitted. This exercises the real progressive form and
// receipt navigation without creating a record or requiring a test account.
async function checkRegistration(page) {
  const mobile = page.locator(".login-languages-small");
  const changeLanguage = async locale => {
    await mobile.locator("summary").click();
    await mobile.locator('a[lang="' + locale + '"]').click();
    await page.locator('main section[lang="' + locale + '"]').first().waitFor();
  };
  const checkFocus = async (button, id) => {
    await page.locator(button).press("Enter");
    await page.waitForFunction(target => document.activeElement?.id === target, id);
    assert.ok(await page.locator("#" + id).evaluate(e => {
      const style = getComputedStyle(e);
      return e.matches(":focus-visible") && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 1;
    }), "Missing keyboard focus on " + id);
  };
  await page.setViewportSize({ width: 375, height: 812 });
  const start = new URL("/agency/register?lang=fr", origin);
  await page.goto(start.href);
  await page.locator("form[data-enhanced=true] #reg-legalName").waitFor();
  const name = page.locator("#reg-legalName");
  await checkFocus("#registration-company .registration-action", "reg-legalName");
  assert.equal(await name.getAttribute("aria-invalid"), "true");
  await name.fill("Voyages du Littoral");
  await page.locator("#reg-city").fill("Alger");
  assert.equal(await page.locator(".registration-imprint strong").textContent(), "Voyages du Littoral");
  await checkFocus("#registration-company .registration-action", "reg-contactFirstName");
  await page.locator("#reg-contactFirstName").fill("Inès");
  await page.locator("#reg-contactLastName").fill("Ben-Ali");
  const email = page.locator("#reg-email");
  await email.fill("controle@gmial.com");
  await email.blur();
  await page.locator(".registration-email-suggestion").waitFor();
  assert.equal(await email.inputValue(), "controle@gmial.com");
  await page.locator(".registration-email-suggestion").press("Enter");
  assert.equal(await email.inputValue(), "controle@gmail.com");
  await email.fill("controle@example.invalid");
  await page.locator("#reg-phone").pressSequentially("550000001");
  await changeLanguage("ar");
  await page.locator("#registration-contact:visible").waitFor();
  assert.equal(await name.inputValue(), "Voyages du Littoral");
  assert.equal(await page.locator("#reg-contactFirstName").inputValue(), "Inès");
  assert.equal(await email.inputValue(), "controle@example.invalid");
  assert.equal(await page.locator(".front-register").getAttribute("dir"), "rtl");
  await checkFocus("#registration-contact .registration-action", "registration-consent");
  assert.ok((await page.locator(".registration-review").innerText()).includes("Inès"));
  await checkFocus("#registration-consent .registration-stage-actions .registration-back", "reg-contactFirstName");
  await checkFocus("#registration-contact .registration-back", "reg-legalName");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  assert.ok(await page.locator(".registration-index a").evaluateAll(links => {
    const boxes = links.map(a => a.getBoundingClientRect());
    return boxes.every((b, i) => b.left >= 0 && b.right <= innerWidth && b.height >= 44 &&
      boxes.slice(i + 1).every(c => c.left >= b.right || c.right <= b.left || c.top >= b.bottom || c.bottom <= b.top));
  }));
  const ref = "AGR-2026-QA0012";
  await page.goto(new URL("/agency/register/success?lang=fr&ref=" + ref, origin).href);
  await changeLanguage("en");
  assert.equal(new URL(page.url()).searchParams.get("ref"), ref);
  assert.ok((await page.locator(".registration-receipt").innerText()).includes(ref));
}

// A user or password manager can fill the server-rendered field before React attaches.
async function checkEarlyIdentifier(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  let resume;
  let deferred = 0;
  const scripts = new Promise(resolve => { resume = resolve; });
  await page.route("**/_next/**", async route => {
    if (route.request().resourceType() === "script") {
      deferred++;
      await scripts;
    }
    await route.continue();
  });
  try {
    await page.goto(new URL("/login?lang=fr", origin).href, { waitUntil: "commit" });
    const input = page.locator("#email");
    await input.fill("exemple@gmial.com");
    assert.ok(deferred > 0, "The check must exercise pre-hydration input");
    resume();
    await page.locator("#login-correction").waitFor();
    assert.equal(await input.inputValue(), "exemple@gmial.com");
    await page.locator("#login-correction").click();
    assert.equal(await input.inputValue(), "exemple@gmail.com");
  } finally {
    resume();
    await page.close();
  }
}

async function main() {
  await fs.mkdir(folder, { recursive: true });
  const browser = await launcher.launch({
    headless: true,
    executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined : undefined,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(11000);
    const captures = [];
    for (const size of Object.keys(dimensions)) {
      for (const locale of Object.keys(titles)) captures.push(await checkView(page, locale, size));
    }
    const email = page.locator("#email");
    const password = page.locator("#password");
    const settleAt = async at => {
      await page.waitForFunction(y => {
        const el = document.querySelector(".login-shade");
        const transform = getComputedStyle(el).transform;
        return !el.getAnimations().length && new DOMMatrixReadOnly(transform).m42 === y;
      }, at, { timeout: 3500 });
    };
    await email.fill("visual-review@gmial.com");
    await page.locator("#login-correction").waitFor();
    assert.equal(await email.inputValue(), "visual-review@gmial.com");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    assert.equal(await email.inputValue(), "visual-review@gmail.com");
    assert.ok(await email.evaluate(el => document.activeElement === el));
    await email.fill("visual-review@example.invalid");
    await page.keyboard.press("Tab");
    await settleAt(177);
    await password.fill("visual-fixture");
    await password.evaluate(el => el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, modifierCapsLock: true })));
    await page.locator(".login-recovery [role=status]:not(:empty)").waitFor();
    const eye = page.getByTestId("password-toggle");
    await eye.click();
    assert.equal(await password.getAttribute("type"), "text");
    assert.equal(await eye.getAttribute("aria-pressed"), "true");
    await settleAt(473);
    assert.equal(await page.locator(".login-recovery [role=status]").textContent(), "");
    await eye.click();
    assert.equal(await eye.evaluate(e => document.activeElement === e), true);
    assert.equal(await password.getAttribute("type"), "password");
    await settleAt(177);
    await email.focus();
    await settleAt(-38);
    const before = await page.evaluate(() => performance.timeOrigin);
    const menu = page.locator(".login-languages-small");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "Français" }).click();
    await page.getByRole("heading", { name: titles.fr }).waitFor();
    assert.equal(await page.evaluate(() => performance.timeOrigin), before);
    assert.equal(await email.inputValue(), "visual-review@example.invalid");
    assert.equal(await password.inputValue(), "visual-fixture");
    assert.equal(await menu.locator("details").getAttribute("open"), null);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(new URL("/login?lang=ar&reset=complete", origin).href);
    assert.equal(await page.locator(".premium-notice[data-tone=success]").isVisible(), true);
    assert.equal(await page.locator(".login-window").evaluate(el => getComputedStyle(el).animationName), "none");
    await password.focus();
    await settleAt(177);
    assert.equal(await page.locator(".login-shade").evaluate(el => getComputedStyle(el).transitionDuration), "0s");
    await eye.click();
    await settleAt(473);
    await eye.click();
    await email.focus();
    await settleAt(-38);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    for (const locale of Object.keys(titles)) {
      await page.goto(new URL("/login?lang=" + locale, origin).href);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const readable = await page.evaluate(() => {
        const extent = selector => document.querySelector(selector).getBoundingClientRect();
        const letters = selector => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return range.getBoundingClientRect();
        };
        const separate = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
        return document.documentElement.scrollWidth === innerWidth &&
          separate(letters(".login-intro h1"), extent(".login-window")) &&
          separate(extent(".login-brand .public-signature"), extent(".login-languages-small summary"));
      });
      assert.ok(readable, "200% text collision in " + locale);
    }
    await page.locator(".login-recovery a").click();
    await page.getByRole("heading", { name: "استعادة الوصول إلى الحساب" }).waitFor();
    await page.goto(new URL("/login?lang=fr&reason=session-expired", origin).href);
    assert.equal(await page.locator(".login-controls > [role=status]").isVisible(), true);
    await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
    await page.waitForURL(url => url.pathname === "/forgot-password");
    assert.equal(await page.locator(".premium-public-header").isVisible(), true);
    await checkRegistration(page);
    await checkEarlyIdentifier(browser);
    console.log(JSON.stringify({ engine, captures, checked: ["email entered before app scripts", "registration draft, correction, keyboard, RTL and receipt continuity", "responsive film wordmark", "RTL reading order and fixed photograph", "reversible privacy blind", "keyboard correction and Caps Lock", "reduced motion", "native verification slot", "password visibility", "locale switch and input retention", "320px and 200% type", "notices", "recovery navigation"] }, null, 2));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
