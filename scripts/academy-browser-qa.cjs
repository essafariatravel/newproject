// Real authenticated browser qualification, synthetic fixtures only.
const assert=require("node:assert/strict");
const {readFileSync,mkdirSync}=require("node:fs");
const {join}=require("node:path");
const {chromium}=require("playwright");
const base="http://127.0.0.1:3011";
async function main(){
 if(process.env.GITHUB_ACTIONS!=="true"||process.env.VERCEL||process.env.VERCEL_ENV||process.env.DATABASE_URL!=="postgresql://postgres:postgres@127.0.0.1:5434/essafaria_test")throw Error("LOCAL_BROWSER_ONLY");
 const sessions=JSON.parse(readFileSync(join(process.env.RUNNER_TEMP,"academy-local-session.json"),"utf8")),dir=join(".screenshots","qa");mkdirSync(dir,{recursive:true});const browser=await chromium.launch({headless:true});let count=0;const stamp=new Date().toISOString().replace(/[:.]/g,"-");
 try{
 for(const [role,routes,selector] of [["agency",["/portal/academy","/portal/academy?view=library","/portal/academy?view=compare","/portal/academy?view=supplements","/portal/academy?view=assessment","/portal/academy/profile"],".academy-workspace"],["owner",["/admin/academy","/admin/academy/content","/admin/academy/resources","/admin/academy/analytics","/admin/academy/dependencies"],".academy-studio"]]){
 const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.addCookies([{name:"evos_session",value:sessions[role],url:base,httpOnly:true,sameSite:"Lax"}]);const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message.slice(0,200)));
 for(const locale of ["fr","en","ar"]){
 await context.addCookies([{name:"evos_ui_locale",value:locale,url:base}]);
 for(const [i,route] of routes.entries()){
 for(const width of i===0?[320,390,768,1440]:[390,1440]){
 await page.setViewportSize({width,height:900});const response=await page.goto(base+route,{waitUntil:"domcontentloaded",timeout:60000});assert(response?.ok(),role+" "+route+" HTTP "+response?.status());const main=page.locator(selector);await main.waitFor({state:"visible",timeout:30000});assert(new URL(page.url()).pathname===route.split("?")[0],"Unexpected redirect");await page.evaluate(()=>document.fonts.ready);
 const m=await page.evaluate(sel=>{const e=document.querySelector(sel);return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dir:e?.getAttribute("dir"),root:document.documentElement.dir,mainWidth:e?.getBoundingClientRect().width??0}},selector);
 assert.equal(m.dir,locale==="ar"?"rtl":"ltr","Content direction");assert.equal(m.root,locale==="ar"?"rtl":"ltr","Shell direction");assert(m.scroll<=m.width+2,role+" "+route+" "+locale+" "+width+" overflow "+m.scroll+"/"+m.width);assert(m.mainWidth>0&&m.mainWidth<=m.width+2,"Invalid workspace width");
 if(route.includes("view=library"))await page.getByText(({fr:"Guide de démonstration",en:"Demonstration guide",ar:"دليل تجريبي"})[locale],{exact:true}).waitFor({state:"visible"});
 if(route.endsWith("/profile"))assert(await page.locator(".academy-profile").count()===1,"Missing learning profile");
 if(route.includes("view=supplements"))assert(await page.locator(".academy-supplement-list .academy-row").count()===10,"Missing V1 profession courses");
 if(width===390||width===1440){await page.screenshot({path:join(dir,stamp+"-"+role+"-"+locale+"-"+i+"-"+width+".png"),fullPage:true,animations:"disabled"})}
 count++;console.log("PASS "+role+" "+locale+" "+width+" "+route);
 }}}
 assert.equal(errors.length,0,"Client page errors: "+errors.join("; "));await context.close();
 }
 const anon=await browser.newContext();const p=await anon.newPage();await p.goto(base+"/portal/academy",{waitUntil:"domcontentloaded"});assert(new URL(p.url()).pathname.startsWith("/login"),"Anonymous access not denied");await anon.close();
 const agency=await browser.newContext();await agency.addCookies([{name:"evos_session",value:sessions.agency,url:base,httpOnly:true}]);const denied=await agency.newPage();await denied.goto(base+"/admin/academy/resources",{waitUntil:"domcontentloaded"});assert(!new URL(denied.url()).pathname.startsWith("/admin"),"Agency entered Studio");await agency.close();
 console.log("ACADEMY_BROWSER_MATRIX_PASS "+count+" authenticated renders + 2 access checks");
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.message);process.exit(1)});
