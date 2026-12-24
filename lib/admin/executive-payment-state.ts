import type { ExecutiveDashboardData } from "@/lib/admin/executive";

type Detail = ExecutiveDashboardData["paymentHealth"];
type Assessment =
  | { status:"not-checked"|"loading"|"error"; count:null; checkedAt:null }
  | { status:"ready"; count:number; checkedAt:string };
type DetailState =
  | { status:"closed"|"loading"|"error" }
  | { status:"ready"; data:Detail };
export type PaymentCheckState = { assessment:Assessment; detail:DetailState; busy:boolean; detailOpen:boolean };

export const INITIAL_PAYMENT_CHECK:PaymentCheckState = {
  assessment:{status:"not-checked",count:null,checkedAt:null}, detail:{status:"closed"}, busy:false, detailOpen:false,
};
const loading:Assessment = {status:"loading",count:null,checkedAt:null};
const unknown:Assessment = {status:"error",count:null,checkedAt:null};
const timestamp = (value:unknown):value is string => typeof value==="string" && Number.isFinite(Date.parse(value));
const count = (value:unknown):value is number => typeof value==="number" && Number.isSafeInteger(value) && value>=0;

function parseAssessment(raw:unknown):Assessment {
  const data=(raw as {data?:{timestamp?:unknown;totalAffected?:unknown}}|null)?.data;
  if(!data || !timestamp(data.timestamp) || !count(data.totalAffected)) return unknown;
  return {status:"ready",count:data.totalAffected,checkedAt:data.timestamp};
}
function parseDetail(raw:unknown):{assessment:Assessment; detail:DetailState} {
  const body=raw as {checkedAt?:unknown;data?:Detail}|null;
  const d=body?.data, checkedAt=body?.checkedAt;
  if(!d || !timestamp(checkedAt) || !count(d.summary?.totalAffected) ||
      !Array.isArray(d.affectedUsers) || d.affectedUsers.length!==d.summary.totalAffected)
    return {assessment:unknown,detail:{status:"error"}};
  return {assessment:{status:"ready",count:d.summary.totalAffected,checkedAt},detail:{status:"ready",data:d}};
}

/** One explicit payment request at a time; the detail response also updates
 * the aggregate KPI. Closing discards identity-bearing detail, but does not
 * immediately launch a competing summary while an earlier scan is running.
 * Aborting on unmount protects client state; it cannot promise DB cancellation. */
export function createExecutivePaymentCheck(fetcher:typeof fetch, onState:(state:PaymentCheckState)=>void) {
  let state=INITIAL_PAYMENT_CHECK, disposed=false, detailOpen=false;
  let active:{kind:"payment-summary"|"payment";controller:AbortController}|null=null;
  const publish=(assessment:Assessment, detail:DetailState, busy:boolean)=>{
    if(disposed)return;
    state={assessment,detail,busy,detailOpen}; onState(state);
  };
  const start=async(kind:"payment-summary"|"payment")=>{
    if(disposed||active)return;
    const run={kind,controller:new AbortController()};
    active=run;
    publish(loading,detailOpen?{status:"loading"}:{status:"closed"},true);
    try {
      const response=await fetcher("/api/admin/executive-details?kind="+kind,{signal:run.controller.signal,cache:"no-store"});
      if(!response.ok)throw Error("unavailable");
      const body=await response.json();
      if(disposed || active!==run || run.controller.signal.aborted)return;
      if(kind==="payment-summary"){
        publish(parseAssessment(body),detailOpen?{status:"loading"}:{status:"closed"},true);
      } else {
        const result=parseDetail(body);
        publish(result.assessment,detailOpen?result.detail:{status:"closed"},true);
      }
    } catch {
      if(!disposed && active===run && !run.controller.signal.aborted)
        publish(unknown,detailOpen?{status:kind==="payment"?"error":"loading"}:{status:"closed"},true);
    } finally {
      if(!disposed && active===run){
        active=null;
        // If a founder explicitly opens detail during the summary request,
        // the summary finishes first; never start both scans together.
        if(detailOpen && kind==="payment-summary") void start("payment");
        else publish(state.assessment,state.detail,false);
      }
    }
  };
  return {
    checkSummary(){if(!detailOpen&&!active)void start("payment-summary");},
    openDetail(){
      if(disposed||detailOpen)return;
      detailOpen=true;
      if(active)publish(state.assessment,{status:"loading"},true);
      else void start("payment");
    },
    closeDetail(){
      if(disposed||!detailOpen)return;
      detailOpen=false;publish(state.assessment,{status:"closed"},Boolean(active));
    },
    retryDetail(){if(detailOpen&&!active)void start("payment");},
    dispose(){disposed=true;active?.controller.abort();active=null;state=INITIAL_PAYMENT_CHECK;},
  };
}
