import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient, QueryResultRow } from "pg";
import { pool, type db } from "@/lib/db";
import { retryDatabaseRead } from "@/lib/database-read-resilience";

// The deadlines belong to this read only. Neither SET survives a transaction
// pooler checkout. Do not hold a connection across object or network I/O.
function withReadLimits<T>(read:(client:PoolClient)=>Promise<T>){
  return retryDatabaseRead(async()=>{
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query("BEGIN READ ONLY; SET LOCAL statement_timeout='8s'; SET LOCAL lock_timeout='1500ms'");
      const result=await read(client);
      await client.query("COMMIT");
      return result;
    }catch(error){
      try{await client.query("ROLLBACK")}catch{discard=true}
      throw error;
    }finally{client.release(discard)}
  });
}

export function workspaceQuery<Row extends QueryResultRow>(sql:string,values:unknown[]){
  return withReadLimits(client=>client.query<Row>(sql,values));
}

// Bind the shared list helpers to this transaction. A call through the global
// pool would wait outside both limits and could stall the rest of the page.
export function workspaceSelect<T>(read:(reader:Pick<typeof db,"select">)=>Promise<T>){
  return withReadLimits(client=>read(drizzle(client)));
}
