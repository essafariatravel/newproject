// In-memory model of the small subset of Drizzle used by portal-gmail.ts.
// No network, no database and no real user data. Node 24 test harness only.
const table = name => new Proxy({table:name},{get:(obj,field)=> field==='table'?name:{name,field}});
export const agencyRegistrationFollowupTokens=table('agencyRegistrationFollowupTokens'),
  agencyRegistrationRequests=table('agencyRegistrationRequests'), accountRecoveryRequests=table('accountRecoveryRequests'),
  applicationPriceAdjustments=table('applicationPriceAdjustments');
export const notifications=table('notifications'), users=table('users'), agencies=table('agencies'),
  agencyRegistrations=table('agencyRegistrations'), accountAccessTokens=table('accountAccessTokens'),
  accountActivationTokens=table('accountActivationTokens'), applications=table('applications'), documentRequests=table('documentRequests');
const val=(row,field)=>field?.field?row[field.name]?.[field.field]??null:field;
export const eq=(a,b)=>row=>val(row,a)!=null&&val(row,a)===val(row,b);
export const gt=(a,b)=>row=>val(row,a)>val(row,b);
export const inArray=(a,set)=>row=>set.includes(val(row,a));
export const isNull=a=>row=>val(row,a)===null;
export const and=(...checks)=>row=>checks.every(check=>check(row));
export const fixture={};
export const hashToken=t=>'test-hash-'+t;
export const pool={};
export const db={
  select(fields) {
    let rows=[];
    function join(table,check,optional) {
      rows=rows.flatMap(row=>{
        const hits=fixture[table.table].map(value=>({...row,[table.table]:value})).filter(check);
        return optional&&!hits.length?[row]:hits;
      });
      return query;
    }
    const query={
      from(t){rows=fixture[t.table].map(value=>({[t.table]:value}));return query;},
      innerJoin(t,check){return join(t,check,false);},
      leftJoin(t,check){return join(t,check,true);},
      where(check) {
        const result=rows.filter(check).map(row=>Object.fromEntries(Object.entries(fields).map(([key,col])=>[key,val(row,col)])));
        Object.defineProperty(result,'limit',{value:n=>result.slice(0,n)});
        return result;
      }
    };
    return query;
  }
};
export function after(task){if(fixture.noContext)throw Error('no context');fixture.tasks.push(task);}
export function gmailReadiness(){return {ready:fixture.ready};}
export async function sendGmail(_pool,input){fixture.sent.push(input);return 'accepted';}
