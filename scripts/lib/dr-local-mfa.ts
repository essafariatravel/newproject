import { createRequire } from "node:module";
import { generate } from "otplib";

type SyntheticRestore = {
  url:string; ref:string; mode:string|null; database?:string; schema:string;
  environment?:string; account:string; role:string; synthetic:boolean;
};

export function assertLocalMfaDrill(input:SyntheticRestore) {
  if (input.url!=="http://127.0.0.1:3317/" || input.ref!=="LOCAL-SYNTHETIC-APP-E2E-0001" ||
      input.mode!=="LOCAL" || input.environment!=="RESTORE_TEST" || input.schema!=="visa_os" ||
      !/^postgresql:\/\/postgres(?::[a-f0-9]{48})?@127\.0\.0\.1:5441\/essafaria_dr_target$/.test(input.database??"") ||
      input.account!=="dr-staff@example.invalid" || input.role!=="SUPER_ADMIN" || !input.synthetic) {
    throw new Error("Only the isolated synthetic recovery fixture can run this challenge");
  }
}

type LocalRoute = { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> };

/** Complete the real MFA form with the disposable fixture's authenticator.
 * The staff session is still pending on entry. Only the application can
 * consume the code and rotate that session after successful verification. */
export async function verifySyntheticStaffRead(scope:SyntheticRestore, input:{
  secret:string; session:string; cookieName:string; applicationId:string; reference:string;
}) {
  assertLocalMfaDrill(scope);
  const origin=new URL(scope.url).origin;
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  let stage="start";
  try {
    const context=await browser.newContext({baseURL:origin,locale:"fr-FR",serviceWorkers:"block"});
    await context.route("**/*",(route:LocalRoute)=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    await context.addCookies([{name:input.cookieName,value:input.session,url:scope.url,httpOnly:true,sameSite:"Lax"}]);
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    stage="pending";
    const mfa=await page.goto("/mfa");
    if (mfa?.status()!==200 || new URL(page.url()).pathname!=="/mfa") throw new Error();
    stage="challenge";
    const code=page.locator("#mfa-code");
    await code.waitFor({state:"visible"});
    await code.fill(await generate({secret:input.secret}));
    await page.locator("form:has(#mfa-code) button").first().click();
    stage="verification";
    await page.waitForURL(origin+"/admin",{waitUntil:"domcontentloaded"});
    stage="staff read";
    const path="/admin/applications/"+input.applicationId;
    const result=await page.goto(path);
    if (result?.status()!==200 || new URL(page.url()).pathname!==path ||
        !(await result.text()).includes(input.reference)) throw new Error();
    return result.status() as number;
  } catch {
    throw new Error("Synthetic staff recovery verification failed at "+stage);
  } finally {
    await browser.close();
  }
}
