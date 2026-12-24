// Exact route/loader regression with synthetic data only; no Prisma or Supabase connection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { timingSafeEqual } from "node:crypto";
import ts from "typescript";

function load(path, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, Request, Response, Headers, URL, Buffer, console: { error() {} },
    require(name) { assert.ok(Object.hasOwn(dependencies,name), "Unexpected import: "+name); return dependencies[name]; },
  });
  return exports;
}

const now = new Date("2026-12-24T05:00:00Z");
function fixture({ failPayment = false, failCore = false, failDetail = false } = {}) {
  const calls = [];
  const tx = (userId, days, createdAt, premiumUntil, isPremium = false) => ({
    id: userId+"-"+days, type:"MURID_PREMIUM", amount:100, userId, reference:null, orderId:null,
    metadata:{durationDays:days}, createdAt:new Date(createdAt),
    user:{id:userId,fullName:"QA only",email:userId+"@example.invalid",role:"MURID",isPremium,premiumUntil:premiumUntil?new Date(premiumUntil):null},
  });
  const rows = [
    tx("one",30,"2026-12-01",null),
    tx("one",60,"2026-12-01",null),
    tx("expired",30,"2026-10-01",null),
    tx("covered",30,"2026-12-01","2027-01-01",true),
    tx("custom",500,"2026-01-01","2026-12-25",true),
  ];
  const call = (name, args, result) => { calls.push({name,args}); return result; };
  const db = {
    user: {
      count:async args=>{ if(failCore)throw Error("core unavailable"); return call("user.count",args,3); },
      findMany:async args=>{if(failDetail)throw Error("detail unavailable");return call("user.findMany",args,[]);},
    },
    userUnitProgress:{count:async args=>call("userUnitProgress.count",args,0)},
    transaksi:{
      count:async args=>call("transaksi.count",args,0),
      findMany:async args=>{call("transaksi.findMany",args,null);if(failPayment)throw Error("payment unavailable");return rows;},
      aggregate:async args=>call("transaksi.aggregate",args,{_sum:{amount:0}}),
    },
    xPTransaction:{groupBy:async args=>call("xPTransaction.groupBy",args,[])},
    progresKompetensi:{count:async args=>call("progresKompetensi.count",args,0)},
    studentKarya:{count:async args=>call("studentKarya.count",args,0)},
    aIUsage:{count:async args=>call("aIUsage.count",args,0)},
  };
  const timezone = load("../lib/admin/analytics-timezone.ts");
  const executive = load("../lib/admin/executive.ts", {"@/lib/db":{db},"@/lib/admin/analytics-timezone":timezone});
  const summary = load("../lib/admin/executive-summary.ts", {"@/lib/db":{db},"@/lib/admin/analytics-timezone":timezone,"@/lib/admin/executive":executive});
  let user = null;
  const session = {getUser:async()=>user};
  const next = {NextResponse:{json:(data,options)=>Response.json(data,options)}};
  const guard = load("../lib/admin/guard.ts", {
    "node:crypto":{timingSafeEqual},"next/server":next,"next/headers":{headers:async()=>new Headers()},
    "@/lib/supabase/server":session,"@/lib/admin/audit":{logAdminAction:()=>{throw Error("unexpected audit write");}},
    "@/lib/admin/confirm":{ADMIN_CONFIRM_HEADER:"x-admin-confirm",ADMIN_CONFIRM_PHRASE:"KONFIRMASI",requiresTypedConfirm:()=>false},
  });
  const route = load("../app/api/admin/executive-details/route.ts", {
    "next/server":next,"@/lib/supabase/server":session,"@/lib/admin/guard":guard,
    "@/lib/admin/executive-summary":summary,"@/lib/admin/executive":executive,
  });
  return {calls,summary,executive,route,setUser:v=>{user=v}};
}

test("core uses 7 calls, distinct user mismatch count and no identity fields", async()=>{
  const f=fixture();
  const data=await f.summary.getExecutiveCoreSummary(now);
  assert.equal(f.calls.length,7);
  assert.equal(data.completedUnits7d,0);
  assert.equal(data.paymentMismatchCount,2);
  const select=f.calls.find(c=>c.name==="transaksi.findMany").args.select;
  assert.equal(select.userId,true);
  assert.equal(select.user.select.isPremium,true);
  assert.equal(select.user.select.premiumUntil,true);
  assert.ok(!("fullName" in select.user.select) && !("email" in select.user.select));
  assert.ok(!JSON.stringify(data).includes("@example.invalid"));
  assert.equal(f.calls.filter(c=>c.name==="user.findMany"||c.name==="xPTransaction.groupBy").length,0);
  const detail=await f.executive.getExecutivePaymentHealth(now);
  assert.equal(detail.summary.totalAffected,data.paymentMismatchCount,"same exact mismatch rule and unique user count");
});

test("failed payment assessment is unknown, other core failure is not a zero summary", async()=>{
  const f=fixture({failPayment:true});
  assert.equal((await f.summary.getExecutiveCoreSummary(now)).paymentMismatchCount,null);
  await assert.rejects(()=>fixture({failCore:true}).summary.getExecutiveCoreSummary(now));
});

test("legacy detail aggregate query only, no cohort or payment identity fetch", async()=>{
  const f=fixture();
  const result=await f.summary.getExecutiveLegacyDetails(now);
  assert.equal(f.calls.length,16);
  assert.equal(f.calls.filter(c=>c.name==="transaksi.findMany").length,0);
  assert.equal(f.calls.filter(c=>c.name==="user.findMany").length,1,"single existing MRR breakdown calculation");
  assert.equal(result.revenue.mrr.value,result.revenue.mrrBreakdown.total);
  assert.ok(!("retention" in result) && !("paymentHealth" in result));
  assert.ok(!JSON.stringify(result).includes("@example.invalid"));
});

test("exact GET and withAdmin reject no session/nonfounder before any data read; founder requests one report", async()=>{
  const f=fixture();
  const req = kind => new Request("http://localhost/api/admin/executive-details?kind="+kind);
  assert.equal((await f.route.GET(req("legacy"))).status,401);
  f.setUser({role:"MURID",isFounder:false});
  assert.equal((await f.route.GET(req("payment"))).status,403);
  f.setUser({role:"ADMIN",isFounder:false});
  assert.equal((await f.route.GET(req("legacy"))).status,403);
  assert.equal(f.calls.length,0);
  f.setUser({role:"GURU",isFounder:true});
  assert.equal((await f.route.GET(req("invalid"))).status,400);
  assert.equal(f.calls.length,0);
  let response=await f.route.GET(req("legacy"));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(f.calls.filter(c=>c.name==="transaksi.findMany").length,0);
  assert.ok(!JSON.stringify(await response.json()).includes("@example.invalid"));
  const prior=f.calls.length;
  response=await f.route.GET(req("payment"));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(f.calls.length-prior,1);
  assert.ok((await response.json()).data.affectedUsers.length>0);
});

test("detail failures return independent retryable 503; no false empty data", async()=>{
  const f=fixture({failDetail:true});
  f.setUser({role:"GURU",isFounder:true});
  const response=await f.route.GET(new Request("http://localhost/api/admin/executive-details?kind=legacy"));
  assert.equal(response.status,503);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal((await f.summary.getExecutiveCoreSummary(now)).paymentMismatchCount,2);
});

test("actual executive page reads only core on founder entry and none without founder session", async()=>{
  const f=fixture();
  let user=null;
  const redirect=()=>{throw Error("QA redirected");};
  const component=()=>null;
  const jsx=(type,props)=>({type,props});
  const page=load("../app/(dashboard)/admin/executive/page.tsx",{
    "react/jsx-runtime":{jsx,jsxs:jsx},
    "@/lib/supabase/server":{getUser:async()=>user},
    "next/navigation":{redirect},
    "@/lib/buku/pilot-access":{lingkupLaporanAktivasi:()=>null},
    "@/lib/auth/super-founder":{isSuperFounder:()=>false},
    "@/lib/admin/executive-summary":f.summary,
    "@/components/admin/ExecutiveDashboardView":{ExecutiveDashboardView:component},
  });
  await assert.rejects(()=>page.default(),/QA redirected/);
  user={role:"ADMIN",isFounder:false};
  await assert.rejects(()=>page.default(),/QA redirected/);
  assert.equal(f.calls.length,0);
  user={role:"GURU",isFounder:true};
  const rendered=await page.default();
  assert.equal(rendered.type,component);
  assert.equal(f.calls.length,7);
  assert.ok(!("retention" in rendered.props.data) && !("paymentHealth" in rendered.props.data));
});

test("deferred report cancels the first dev-remount dispatch and ignores stale results", async()=>{
  const source=readFileSync(new URL("../components/admin/ExecutiveDashboardView.tsx",import.meta.url),"utf8");
  const start=source.indexOf("  useEffect(() => {\n    const controller = new AbortController();");
  const end=source.indexOf("  }, [kind, attempt]);",start);
  assert.ok(start>=0&&end>start,"actual deferred effect found");
  const body=source.slice(start+"  useEffect(() => {\n".length,end);
  const {outputText}=ts.transpileModule("const setup=()=>{\n"+body+"\n};",{compilerOptions:{target:ts.ScriptTarget.ES2022}});
  const timers=new Map(); let sequence=0; const calls=[],states=[];
  const fakeWindow={
    setTimeout(fn){const id=++sequence;timers.set(id,fn);return id;},
    clearTimeout(id){timers.delete(id);},
  };
  const deferred=[];
  const setup=runInNewContext(outputText+"\nsetup;", {
    AbortController, window:fakeWindow, kind:"payment", setState:value=>states.push(value),
    fetch:(url,options)=>{calls.push({url,signal:options.signal});return new Promise(resolve=>deferred.push(resolve));},
  });
  const firstCleanup=setup();
  firstCleanup(); // React dev StrictMode replay or immediate close before dispatch.
  const secondCleanup=setup();
  assert.equal(calls.length,0);
  for(const [id,fn] of timers){timers.delete(id);fn();}
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,"/api/admin/executive-details?kind=payment");
  secondCleanup();
  assert.equal(calls[0].signal.aborted,true);
  deferred[0]({ok:true,json:async()=>({data:{private:"synthetic"}})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!states.some(s=>s.status==="ready"),"response after close must not update the unmounted report");
});
