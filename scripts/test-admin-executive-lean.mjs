// Exact route/loader regression with synthetic data only; no Prisma or Supabase connection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { timingSafeEqual } from "node:crypto";
import ts from "typescript";

function load(path, dependencies = {}, globals = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, Request, Response, Headers, URL, Buffer, AbortController, console: { error() {} }, ...globals,
    require(name) { assert.ok(Object.hasOwn(dependencies,name), "Unexpected import: "+name); return dependencies[name]; },
  });
  return exports;
}

const now = new Date("2026-12-24T05:00:00Z");
function fixture({ failPayment = false, failCore = false, failDetail = false, emptyPayment = false, stallPayment = false } = {}) {
  let releasePayment;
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
      findMany:async args=>{call("transaksi.findMany",args,null);if(failPayment)throw Error("payment unavailable");if(stallPayment)return await new Promise(resolve=>{releasePayment=()=>resolve(rows);});return emptyPayment?[]:rows;},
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
  return {calls,summary,executive,route,setUser:v=>{user=v},releasePayment:()=>releasePayment?.()};
}

test("core uses six count calls and never waits for the historical payment check", async()=>{
  const f=fixture({stallPayment:true});
  const data=await f.summary.getExecutiveCoreSummary(now);
  assert.equal(f.calls.length,6);
  assert.ok(f.calls.every(c=>c.name.endsWith(".count")));
  assert.equal(data.completedUnits7d,0);
  assert.equal(data.paymentMismatchCount,null);
  assert.equal(data.paymentMismatchState,"not-checked");
  const pending=f.summary.getExecutivePaymentMismatchSummary(now);
  assert.equal(f.calls.filter(c=>c.name==="transaksi.findMany").length,1);
  f.releasePayment();
  assert.equal((await pending).totalAffected,2);
});

test("explicit payment summary counts exact distinct mismatches, without identities or truncation", async()=>{
  const f=fixture();
  const data=await f.summary.getExecutivePaymentMismatchSummary(now);
  assert.equal(f.calls.length,1);
  assert.equal(data.totalAffected,2);
  assert.equal(data.timestamp,now.toISOString());
  const query=f.calls[0].args;
  assert.equal(query.select.userId,true);
  assert.equal(query.select.user.select.isPremium,true);
  assert.equal(query.select.user.select.premiumUntil,true);
  assert.ok(!("fullName" in query.select.user.select) && !("email" in query.select.user.select));
  assert.ok(!("take" in query) && !("createdAt" in query.where));
  assert.ok(!JSON.stringify(data).includes("@example.invalid"));
  const detail=await f.executive.getExecutivePaymentHealth(now);
  assert.equal(detail.summary.totalAffected,data.totalAffected,"same exact mismatch rule and unique user count");
});

test("failed assessment is unknown; verified zero only from a successful empty result", async()=>{
  const f=fixture({failPayment:true});
  assert.equal((await f.summary.getExecutiveCoreSummary(now)).paymentMismatchCount,null);
  await assert.rejects(()=>f.summary.getExecutivePaymentMismatchSummary(now));
  f.setUser({role:"GURU",isFounder:true});
  const response=await f.route.GET(new Request("http://localhost/api/admin/executive-details?kind=payment-summary"));
  assert.equal(response.status,503);
  assert.ok(!("data" in await response.json()));
  const empty=fixture({emptyPayment:true});
  assert.equal((await empty.summary.getExecutivePaymentMismatchSummary(now)).totalAffected,0);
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
  assert.equal((await f.route.GET(req("payment-summary"))).status,403);
  assert.equal(f.calls.length,0);
  f.setUser({role:"GURU",isFounder:true});
  assert.equal((await f.route.GET(req("invalid"))).status,400);
  assert.equal(f.calls.length,0);
  let response=await f.route.GET(req("legacy"));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(f.calls.filter(c=>c.name==="transaksi.findMany").length,0);
  assert.ok(!JSON.stringify(await response.json()).includes("@example.invalid"));
  let prior=f.calls.length;
  response=await f.route.GET(req("payment-summary"));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(f.calls.length-prior,1);
  const aggregate=(await response.json()).data;
  assert.equal(typeof aggregate.totalAffected,"number");
  assert.ok(!("affectedUsers" in aggregate) && !JSON.stringify(aggregate).includes("@example.invalid"));
  prior=f.calls.length;
  response=await f.route.GET(req("payment"));
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(f.calls.length-prior,1);
  const detail=await response.json();
  assert.ok(detail.data.affectedUsers.length>0);
  assert.ok(Number.isFinite(Date.parse(detail.checkedAt)));
});

test("detail failures return independent retryable 503; no false empty data", async()=>{
  const f=fixture({failDetail:true});
  f.setUser({role:"GURU",isFounder:true});
  const response=await f.route.GET(new Request("http://localhost/api/admin/executive-details?kind=legacy"));
  assert.equal(response.status,503);
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal((await f.summary.getExecutiveCoreSummary(now)).paymentMismatchCount,null);
});

test("actual executive page reads only core on founder entry and none without founder session", async()=>{
  const f=fixture();
  let user=null;
  const redirect=()=>{throw Error("QA redirected");};
  const component=()=>null;
  const nalarCard=()=>null;
  const Fragment=Symbol("fragment");
  const jsx=(type,props)=>({type,props});
  const page=load("../app/(dashboard)/admin/executive/page.tsx",{
    "react/jsx-runtime":{jsx,jsxs:jsx,Fragment},
    "@/lib/supabase/server":{getUser:async()=>user},
    "next/navigation":{redirect},
    "@/lib/buku/pilot-access":{lingkupLaporanAktivasi:()=>null},
    "@/lib/auth/super-founder":{isSuperFounder:()=>false},
    "@/lib/admin/executive-summary":f.summary,
    "@/components/admin/ExecutiveDashboardView":{ExecutiveDashboardView:component},
    "@/components/admin/NalarFounderCard":{NalarFounderCard:nalarCard},
  });
  await assert.rejects(()=>page.default(),/QA redirected/);
  user={role:"ADMIN",isFounder:false};
  await assert.rejects(()=>page.default(),/QA redirected/);
  assert.equal(f.calls.length,0);
  user={role:"GURU",isFounder:true};
  const rendered=await page.default();
  assert.equal(rendered.type,Fragment);
  assert.equal(rendered.props.children.length,2);
  const [preview,summary]=rendered.props.children;
  assert.equal(preview.type,nalarCard);
  assert.equal(preview.props.user,user);
  assert.equal(summary.type,component);
  assert.equal(f.calls.length,6);
  assert.ok(!("retention" in summary.props.data) && !("paymentHealth" in summary.props.data));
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
    AbortController, window:fakeWindow, kind:"legacy", setState:value=>states.push(value),
    fetch:(url,options)=>{calls.push({url,signal:options.signal});return new Promise(resolve=>deferred.push(resolve));},
  });
  const firstCleanup=setup();
  firstCleanup(); // React dev StrictMode replay or immediate close before dispatch.
  const secondCleanup=setup();
  assert.equal(calls.length,0);
  for(const [id,fn] of timers){timers.delete(id);fn();}
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,"/api/admin/executive-details?kind=legacy");
  secondCleanup();
  assert.equal(calls[0].signal.aborted,true);
  deferred[0]({ok:true,json:async()=>({data:{private:"synthetic"}})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!states.some(s=>s.status==="ready"),"response after close must not update the unmounted report");
});

function paymentControllerFixture() {
  const {createExecutivePaymentCheck}=load("../lib/admin/executive-payment-state.ts");
  const requests=[], states=[];
  const check=createExecutivePaymentCheck((url,options)=>new Promise(resolve=>requests.push({url,options,resolve})),s=>states.push(s));
  const settle=async(index,response)=>{requests[index].resolve(response);await new Promise(resolve=>setImmediate(resolve));};
  return {check,requests,states,settle,last:()=>states.at(-1)};
}
const checkedAt="2026-12-24T05:00:00.000Z";
const summaryResponse=n=>Response.json({data:{timestamp:checkedAt,totalAffected:n}});
const detailResponse=n=>Response.json({checkedAt,data:{summary:{totalAffected:n,totalRevenueAtRisk:0,affectedByRole:{murid:n,guru:0}},affectedUsers:Array.from({length:n},(_,i)=>({id:"fixture-"+i}))}});
test("payment controller explicit checks, unknown/error, verified zero and retry",async()=>{
  const f=paymentControllerFixture();
  assert.equal(f.requests.length,0);
  f.check.checkSummary();f.check.checkSummary();
  assert.equal(f.requests.length,1);
  assert.equal(f.last().assessment.status,"loading");
  assert.equal(f.last().assessment.count,null);
  await f.settle(0,new Response(null,{status:503}));
  assert.equal(f.last().assessment.status,"error");assert.equal(f.last().assessment.count,null);
  f.check.checkSummary();await f.settle(1,summaryResponse(0));
  assert.equal(f.last().assessment.status,"ready");assert.equal(f.last().assessment.count,0);
  assert.equal(f.last().assessment.checkedAt,checkedAt);
  assert.equal(f.requests.every(r=>r.options.cache==="no-store"),true);
  f.check.dispose();
});
test("detail-only request provides both cards; summary cannot duplicate an open detail",async()=>{
  const f=paymentControllerFixture();f.check.openDetail();f.check.openDetail();f.check.checkSummary();
  assert.equal(f.requests.length,1);assert.equal(f.requests[0].url,"/api/admin/executive-details?kind=payment");
  await f.settle(0,detailResponse(2));f.check.checkSummary();
  assert.equal(f.requests.length,1);assert.equal(f.last().detail.status,"ready");assert.equal(f.last().assessment.count,2);
  f.check.closeDetail();assert.equal(f.last().detail.status,"closed");assert.ok(!("data" in f.last().detail));
  f.check.dispose();
});
test("opening detail during aggregate waits; close discards detail and never launches competing scan",async()=>{
  const f=paymentControllerFixture();f.check.checkSummary();f.check.openDetail();
  assert.equal(f.requests.length,1);
  await f.settle(0,summaryResponse(0));
  assert.equal(f.requests.length,2);assert.equal(f.requests[1].url,"/api/admin/executive-details?kind=payment");
  f.check.closeDetail();f.check.checkSummary();assert.equal(f.requests.length,2);
  await f.settle(1,detailResponse(1));
  assert.equal(f.last().assessment.count,1);assert.equal(f.last().detail.status,"closed");assert.ok(!("data" in f.last().detail));
  f.check.dispose();
});
test("close queued detail before summary finishes; malformed payload and unmount never become healthy",async()=>{
  const f=paymentControllerFixture();f.check.checkSummary();f.check.openDetail();f.check.closeDetail();
  await f.settle(0,Response.json({data:{timestamp:checkedAt,totalAffected:null}}));
  assert.equal(f.requests.length,1);assert.equal(f.last().assessment.status,"error");assert.equal(f.last().assessment.count,null);
  f.check.openDetail();await f.settle(1,Response.json({checkedAt,data:{summary:{totalAffected:0},affectedUsers:[{}]}}));
  assert.equal(f.last().assessment.status,"error");assert.equal(f.last().detail.status,"error");
  f.check.retryDetail();const before=f.states.length;f.check.dispose();
  assert.equal(f.requests[2].options.signal.aborted,true);
  await f.settle(2,detailResponse(0));assert.equal(f.states.length,before);
});

test("actual Founder UI renders honest check states and detail-only shared count",async()=>{
  const requests=[], hooks=[];let cursor=0, effects=[];
  const jsx=(type,props)=>({type,props});
  const react={
    useState(initial){const i=cursor++;if(!hooks[i])hooks[i]={value:initial};return [hooks[i].value,value=>{hooks[i].value=typeof value==="function"?value(hooks[i].value):value;}];},
    useRef(initial){const i=cursor++;return hooks[i]??=( {current:initial} );},
    useEffect(fn,deps){const i=cursor++;const old=hooks[i];if(!old||deps.some((v,j)=>v!==old.deps[j]))effects.push(()=>{old?.cleanup?.();hooks[i]={deps,cleanup:fn()};});},
  };
  const {ExecutiveDashboardView}=load("../components/admin/ExecutiveDashboardView.tsx",{
    "react/jsx-runtime":{jsx,jsxs:jsx,Fragment:"fragment"},"react":react,
    "next/link":{default:"link"},"@/lib/admin/menu":{NO_BOOK_ACCESS:{activationReport:false,batchPrint:false}},
    "lucide-react":Object.fromEntries(["Activity","ArrowRight","BookOpen","Crown","Database","FileText","ShieldAlert","ShieldCheck","Users","Wallet","BarChart3"].map(k=>[k,k])),
    "@/components/admin/PaymentHealthAlert":{PaymentHealthAlert:"repair"},
    "@/components/admin/LivePulseCard":{LivePulseCard:"pulse"},
    "@/lib/admin/executive-payment-state":load("../lib/admin/executive-payment-state.ts"),
  },{fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,resolve}))});
  const data={timestamp:checkedAt,users:{total:3,murid:2,guru:1},premiumRecorded:1,completedUnits7d:0,pendingTransactions:0,paymentMismatchCount:null,paymentMismatchState:"not-checked"};
  const render=()=>{cursor=0;effects=[];const tree=ExecutiveDashboardView({data});effects.forEach(fn=>fn());return tree;};
  const flat=node=>Array.isArray(node)?node.flatMap(flat):node&&typeof node==="object"?[node,...flat(node.props?.children)]:[];
  const metric=tree=>flat(tree).find(n=>n.props?.label==="Akses perlu dicek").props;
  const button=(tree,label)=>flat(tree).find(n=>n.type==="button"&&n.props?.children===label).props;
  const disclosure=tree=>flat(tree).find(n=>n.type==="details"&&flat(n).some(x=>x.type==="summary"&&x.props?.children==="Rincian dan tindakan perbaikan akses")).props;
  const settle=async(index,response)=>{requests[index].resolve(response);await new Promise(resolve=>setImmediate(resolve));};
  let tree=render();assert.equal(requests.length,0);assert.equal(metric(tree).value,null);assert.equal(metric(tree).description,"Belum diperiksa");
  button(tree,"Periksa akses").onClick();tree=render();assert.equal(metric(tree).description,"Memeriksa…");
  await settle(0,new Response(null,{status:503}));tree=render();assert.equal(metric(tree).value,null);assert.equal(metric(tree).description,"Belum tersedia");
  button(tree,"Coba lagi periksa akses").onClick();await settle(1,summaryResponse(0));tree=render();
  assert.equal(metric(tree).value,0);assert.equal(metric(tree).description,"Tidak terindikasi");
  disclosure(tree).onToggle({currentTarget:{open:true}});tree=render();
  assert.equal(requests.length,3);assert.equal(requests[2].url,"/api/admin/executive-details?kind=payment");
  assert.equal(button(tree,"Periksa akses").disabled,true);
  await settle(2,detailResponse(2));tree=render();
  assert.equal(metric(tree).value,2);assert.equal(button(tree,"Periksa ulang akses").disabled,true);
  assert.ok(flat(tree).some(n=>n.type==="repair"));
  disclosure(tree).onToggle({currentTarget:{open:false}});tree=render();
  assert.ok(!flat(tree).some(n=>n.type==="repair"));assert.equal(button(tree,"Periksa ulang akses").disabled,false);
  assert.equal(requests.length,3);hooks.forEach(x=>x?.cleanup?.());
});
