import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { writeFile, unlink } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { Client } from "pg";

// Next can load these files after the parent has scrubbed the child environment.
export function assertUnconfiguredCheckout(files:readonly string[]=readdirSync(".")) {
  if(files.some(file=>/^\.env(?:\.(?:development|production|test))?(?:\.local)?$/i.test(file)))
    throw new Error("Local qualification requires an unconfigured checkout");
}

export async function checkLocalAppPort(port:3197|3317|3528) {
  // Do not mistake an unrelated local web server for this drill's child.
  await new Promise<void>((resolve,reject)=>{
    const probe=createServer();
    probe.once("error",()=>reject(new Error("Local qualification port unavailable")));
    probe.listen({host:"127.0.0.1",port,exclusive:true},()=>probe.close(err=>err?reject(err):resolve()));
  });
}

// The two opt-in drills must never reuse a running application database.
export function qualificationEnv(source: Record<string,string|undefined> = process.env): NodeJS.ProcessEnv {
  if (source.NODE_ENV === "production" || ["VERCEL","VERCEL_ENV","VERCEL_TARGET_ENV","VERCEL_GIT_COMMIT_REF",
    "DATABASE_URL","MIGRATION_DATABASE_URL","PGHOST","PGDATABASE"].some(key=>source[key])) {
    throw new Error("Local qualification requires an unconfigured checkout");
  }
  const allowed=/^(path|systemroot|windir|comspec|pathext|home|userprofile|appdata|localappdata|tmp|temp|tmpdir|lang|lc_all)$/i;
  return {...Object.fromEntries(Object.entries(source).filter(([key])=>allowed.test(key))),NODE_ENV:"test"};
}

export function localTools(bin: string,port: number) {
  if (!path.isAbsolute(bin) || (port !== 5441 && port !== 5442)) throw new Error("Invalid qualification tools or port");
  const tool=(name:string)=>path.join(bin,name+(process.platform==="win32"?".exe":""));
  return {initdb:tool("initdb"),control:tool("pg_ctl"),dump:tool("pg_dump"),restore:tool("pg_restore"),
    options:`-p ${port} -h 127.0.0.1 -c unix_socket_directories=`};
}

/** Start an empty, password-protected cluster with matching server and client
 * binaries. The parent owns the unique temporary root and removes it on exit. */
export async function startQualificationCluster(bin:string, directory:string, port:number, password:string) {
  const env=qualificationEnv(), tools=localTools(bin,port);
  const run=(file:string,args:string[])=>{
    const result=spawnSync(file,args,{env,windowsHide:true,shell:false,timeout:210000,stdio:"ignore"});
    if(result.error||result.status!==0)throw new Error("Local qualification failed at "+path.basename(file)+" "+args[0]);
  };
  if (!path.isAbsolute(directory)|| !/^[a-zA-Z0-9_-]{32,}$/.test(password)) throw new Error("Unsafe local cluster parameters");
  const pwfile=path.join(path.dirname(directory),"init-only");
  await writeFile(pwfile,password+"\n",{flag:"wx",mode:0o600});
  try {
    run(tools.initdb,["--no-sync","--encoding=UTF8","--no-locale","--pgdata",directory,"--username=postgres",
      "--auth=scram-sha-256","--pwfile",pwfile]);
  } finally { await unlink(pwfile); }
  const stop=async()=>run(tools.control,["stop","--pgdata",directory,"--mode","fast","--wait","--timeout","180"]);
  run(tools.control,["start","--pgdata",directory,"--log",path.join(directory,"qualification.log"),
    "--options",tools.options,"--wait","--timeout","180"]);
  const client=new Client({host:"127.0.0.1",user:"postgres",database:"postgres",port,password,ssl:false,connectionTimeoutMillis:30000});
  try {
    await client.connect();
    const {rows:[row]}=await client.query("select current_setting('data_directory') dir,inet_server_addr() ip,inet_server_port() port");
    if(path.resolve(row.dir)!==path.resolve(directory)||row.ip!=="127.0.0.1"||row.port!==port)throw new Error("Wrong local qualification cluster");
    const databases=port===5441?["essafaria_dr_source","essafaria_dr_target"]:["panorama_local_test"];
    for(const database of databases)await client.query("create database "+database);
  } catch(error) {
    await stop();
    throw error;
  } finally {
    await client.end();
  }
  return {stop};
}
