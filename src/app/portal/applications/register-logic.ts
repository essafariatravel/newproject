type Candidate={id:string;needs:readonly unknown[]};

/** Continue in visible order. Keep the current traveller when a second piece is due. */
export function nextOutstanding<T extends Candidate>(rows:readonly T[],id:string,index:number){
  const pending=rows.filter(row=>row.needs.length>0);
  return pending.find(row=>row.id===id)??rows.slice(Math.max(0,index)).find(row=>row.needs.length>0)??pending[0];
}

/** Ignore obsolete responses. The latest query still owns its loading/error state. */
export function ownsReply(latest:number,reply:number){return latest===reply}
