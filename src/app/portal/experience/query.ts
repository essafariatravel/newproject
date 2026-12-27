import "server-only";
import type { QueryResultRow } from "pg";
import { pool } from "@/lib/db";
import { retryDatabaseRead } from "@/lib/database-read-resilience";

// The deadlines belong to this read only. Neither SET survives a transaction
// pooler checkout. Do not hold a connection across object or network I/O.
export function workspaceQuery<Row extends QueryResultRow>(sql:string,values:unknown[]){
  return retryDatabaseRead(async()=>{
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query("BEGIN READ ONLY; SET LOCAL statement_timeout='8s'; SET LOCAL lock_timeout='1500ms'");
      const result=await client.query<Row>(sql,values);
      await client.query("COMMIT");
      return result;
    }catch(error){
      try{await client.query("ROLLBACK")}catch{discard=true}
      throw error;
    }finally{client.release(discard)}
  });
}
