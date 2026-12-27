import { readFile } from "node:fs/promises";
import { Script } from "node:vm";
import { sessionScope, staleWorkspace } from "@/lib/agency-workspace-scope";
import { trainingDocument } from "../src/app/portal/experience/training";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "../src/proxy";
import { extractArtwork } from "../src/app/portal/experience/artwork";
import { experienceEnabled, experiencePath } from "../src/app/portal/experience/routing";
import { GET as script } from "../src/app/portal/experience/script/route";
import { panoramaLabel } from "../src/app/portal/experience/labels";
import { statusForCase } from "../src/app/portal/experience/dossiers";

const branch="codex/isolated-clean-preview-visa-os-public-agence-20261223";
const origin="https://example.test";
function preview(){
  vi.stubEnv("VERCEL_ENV","preview").stubEnv("VERCEL_TARGET_ENV","preview")
    .stubEnv("DATABASE_SCHEMA","visa_os_preview").stubEnv("VERCEL_GIT_COMMIT_REF",branch);
}
afterEach(()=>vi.unstubAllEnvs());

describe("Panorama · live agency documents",()=>{
  it.each(["/portal","/portal/applications","/portal/applications/new","/portal/applicants","/portal/documents",
    "/portal/notifications","/portal/communications","/portal/catalogue-updates","/portal/wallet","/portal/profile","/portal/profile/marketing",
    "/portal/applicants/2ee2f13b-67db-41d6-a2f8-2ceb1f491432","/portal/applications/2ee2f13b-67db-41d6-a2f8-2ceb1f491432"])(
    "preserves link parameters and never serves the offline document on %s",path=>{
      preview();
      for(const method of ["GET","HEAD"]){
        const response=proxy(new NextRequest(origin+path+"?lang=ar&tab=documents",{method}));
        expect(response.headers.get("x-middleware-rewrite")).toBe(origin+experiencePath+"?lang=ar&tab=documents");
        expect(response.cookies.get("evos_ui_locale")).toBeUndefined();
      }
    }
  );
  it("leaves authentication, the public site, specialist routes, actions and Flight untouched",()=>{
    preview();
    for(const path of ["/login","/agency/register","/change-password","/fr","/portal/academy","/admin",
      "/portal/experience","/portal/experience/script","/portal/experience/operations","/portal/applications?_rsc=one"]){
      const response=proxy(new NextRequest(origin+path));
      expect(response.headers.get("x-middleware-rewrite")??"").not.toContain(experiencePath);
    }
    for(const init of [{method:"POST"},{headers:{rsc:"1"}}]){
      expect(proxy(new NextRequest(origin+"/portal",init)).headers.get("x-middleware-rewrite")).toBeNull();
    }
  });
  it("requires the appropriate schema and deployment, including in release builds",async()=>{
    preview();
    vi.stubEnv("DATABASE_SCHEMA","visa_os");
    expect(experienceEnabled()).toBe(false);
    expect((await script(new Request(origin+experiencePath+"/script"))).status).toBe(404);
    preview();
    vi.stubEnv("VERCEL_GIT_COMMIT_REF",branch+"-other");
    expect(experienceEnabled()).toBe(false);
    vi.stubEnv("VERCEL_ENV","production").stubEnv("VERCEL_TARGET_ENV","production");
    expect(experienceEnabled()).toBe(false);
    vi.stubEnv("DATABASE_SCHEMA","visa_os");
    expect(experienceEnabled()).toBe(true);
  });
  it("retains the signed artwork and excludes the fictitious register, scripts and sample PDF",async()=>{
    const dir="src/app/portal/panorama-03-6/";
    const bytes=await readFile(dir+"ESSAFARIA-Panorama-03.6.html");
    const styles=await readFile(dir+"fields.css","utf8");
    const art=extractArtwork(bytes,styles);
    expect(art.style.endsWith(`<style id="panorama-fields">${styles}</style>`)).toBe(true);
    expect(art.style.includes("::picker(select)")).toBe(true);
    expect(art.assets.includes("const lagoon32=")).toBe(true);
    expect(/samplePdf|function seed\(|EV-8248|<script/.test(art.style+art.assets+art.notices)).toBe(false);
    expect(()=>extractArtwork(bytes.subarray(1),styles)).toThrow("Unknown Panorama artwork");
  });
  it("delivers executable presentation code without demonstration actions, a sample account or PII",async()=>{
    preview();
    const url=origin+experiencePath+"/script";
    const res=await script(new Request(url));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("private");
    const body=await res.text();
    expect(()=>new Script(body)).not.toThrow();
    for(const forbidden of ["EV-8248","support@essafaria.example","Envoi simulé","Simuler l’envoi","visaScenario3","visaSeeded3","samplePdf","function seed(","function demoDocument","function openTest("]){
      expect(body.includes(forbidden),forbidden).toBe(false);
    }
    for(const path of ["/api/agency/requests","/api/agency/groups","/api/agency/travellers","/portal/experience/operations"]){
      expect(body.includes(path),path).toBe(true);
    }
    const tag=res.headers.get("etag");
    expect(tag).toBeTruthy();
    const second=await script(new Request(url,{headers:{"if-none-match":tag!}}));
    expect(second.status).toBe(304);
  });
  it("rejects mismatched agencies, identities and sign-ins before processing a stale form",()=>{
    const user={id:"current-user",agencyId:"current-agency",sessionId:"current-session"};
    const marker=sessionScope(user);
    const request = new Request(origin+"/portal/experience/operations", {headers:{"x-panorama-scope":marker}});
    expect(staleWorkspace(request,user)).toBe(false);
    for(const field of ["id","agencyId","sessionId"] as const){
      expect(staleWorkspace(request,{...user,[field]:"replaced"})).toBe(true);
    }
    expect(staleWorkspace(new Request(origin),user)).toBe(false);
    expect(staleWorkspace(new Request(origin,{headers:{"x-panorama-scope":""}}),user)).toBe(true);
  });
  it("keeps the optional exercise and its reset in an isolated, networkless document",async()=>{
    const exercise=await trainingDocument();
    expect(exercise.guide).toContain("connect-src 'none'");
    expect(exercise.guide).toContain("form-action 'none'");
    expect(exercise.guide).toContain('nonce="__PANORAMA_FRAME_NONCE__"');
    expect(exercise.guide).toContain('go("test");');
    expect(exercise.guide).not.toContain('window.testAction3(null,"replayAsk");');
    expect(exercise.guide).not.toContain('id="workspace-data"');
    expect((await trainingDocument(true)).guide).toContain('window.testAction3(null,"replayAsk");');
    preview();
    const js=await (await script(new Request(origin+experiencePath+"/script"))).text();
    expect(js).toContain("frame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals')");
    expect(js).not.toMatch(/allow-same-origin|allow-top-navigation/);
    expect(js).toContain("event.source!==frame.contentWindow||event.origin!=='null'");
    expect(js).not.toMatch(/localStorage|sessionStorage|indexedDB/);
  });
  it("keeps the decision distinct from availability of a verified downloadable visa",()=>{
    expect(statusForCase("APPROVED",false,false)).toBe("approved");
    expect(statusForCase("APPROVED",true,false)).toBe("ready");
    expect(statusForCase("REJECTED",true,true)).toBe("refused");
    expect(statusForCase("SUBMITTED",false,true)).toBe("replace");
    expect(statusForCase("CANCELLED",true,true)).toBe("cancelled");
    expect(statusForCase("DRAFT",false,false)).toBe("draft");
  });
  it("uses the approved compact label without overwriting new catalogue wording",()=>{
    expect(panoramaLabel("Extrait de casier judiciaire")).toBe("Casier judiciaire");
    expect(panoramaLabel("Extrait de casier judiciaire traduit")).toBe("Extrait de casier judiciaire traduit");
  });
});
