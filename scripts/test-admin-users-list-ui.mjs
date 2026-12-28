import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../app/(dashboard)/admin/users/page.tsx", import.meta.url), "utf-8");
const js = ts.transpileModule(source, {compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
}}).outputText;

let index = 0;
const hooks = [];
let effects = [];
const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const react = {
  useState(initial) {
    const i = index++;
    if (!hooks[i]) hooks[i] = { value: typeof initial === "function" ? initial() : initial };
    return [hooks[i].value, value => { hooks[i].value = typeof value === "function" ? value(hooks[i].value) : value; }];
  },
  useRef(value) { const i = index++; return hooks[i] ??= { current: value }; },
  useCallback(fn, deps) {
    const i = index++;
    if (!same(hooks[i]?.deps, deps)) hooks[i] = { fn, deps };
    return hooks[i].fn;
  },
  useEffect(fn, deps) {
    const i = index++;
    if (!same(hooks[i]?.deps, deps)) {
      effects.push(() => { hooks[i]?.cleanup?.(); hooks[i] = { deps, cleanup: fn() }; });
    }
  },
};
let confirm;
const requests = [];
const patches = [];
const oldFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (url.includes("/analytics")) return Response.json({});
  if (init.method === "PATCH") {
    patches.push(JSON.parse(init.body));
    return Response.json({ success: true });
  }
  return await new Promise(resolve => requests.push({ url, settle: rows => resolve(Response.json({
    users: rows, total: 100, pages: 2,
  })) }));
};
const jsx = (type, props) => ({ type, props });
const deps = {
  react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
  "lucide-react": Object.fromEntries(["Crown","Search","Users","X","Loader2","ToggleRight"].map(k => [k, k])),
  "@/components/admin/TypedConfirm": { useTypedConfirm: () => ({ confirm: () => new Promise(resolve => { confirm = resolve; }), dialog: null }), adminConfirmHeaders: () => ({}) },
  "./_components/user-analytics": { UserAnalytics: "analytics" },
};
const out = {};
new Function("require", "exports", js)(key => {
  assert.ok(key in deps, "unexpected module " + key); return deps[key];
}, out);
// The mock analytics endpoint intentionally returns an error to keep its widget
// independent of this list-only test.
globalThis.fetch = ((original) => (url, init) => url.includes("/analytics")
  ? Promise.resolve(new Response(null, { status: 503 })) : original(url, init))(globalThis.fetch);
function render() {
  index = 0; effects = [];
  const tree = out.default();
  effects.forEach(fn => fn());
  return tree;
}
function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (node && typeof node === "object") return [node, ...flatten(node.props?.children)];
  return [];
}
const element = (tree, fn) => {
  const hit = flatten(tree).find(fn);
  assert.ok(hit, "expected rendered control"); return hit;
};
const text = node => Array.isArray(node) ? node.map(text).join("") : node?.props ? text(node.props.children) : typeof node === "string" ? node : "";
const button = (tree, label) => element(tree, n => n.type === "button" && text(n).includes(label));
const findButton = (tree, label) => flatten(tree).find(n => n.type === "button" && text(n).includes(label));
const select = (tree, label) => element(tree, n => n.type === "select" && n.props["aria-label"] === label);
const rowCheckbox = tree => element(tree, n => n.type === "input" && n.props.type === "checkbox");
const flush = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };
const row = id => ({ id, fullName: id, email: id + "@example.invalid", role: "MURID", plan: "MURID_PREMIUM", subscriptionStatus: "ACTIVE", createdAt: "2020-01-01", xp: 0, level: 1 });

try {
  render();
  requests.shift().settle([row("A")]); await flush();
  let tree = render();
  assert.ok(text(tree).includes("Premium Murid"));
  rowCheckbox(tree).props.onChange();
  tree = render();
  const pending = button(tree, "Toggle Premium").props.onClick();
  assert.ok(confirm);
  // Changing filter while confirm pending invalidates captured old IDs synchronously.
  select(tree, "Filter peran").props.onChange({target:{value:"UMUM"}});
  confirm(true); await pending;
  assert.deepEqual(patches, []);
  tree = render(); // start UMUM request
  const old = requests.shift();
  select(tree, "Filter status").props.onChange({target:{value:"premium"}});
  render(); const latest = requests.shift();
  latest.settle([{...row("B"), role:"UMUM", plan:"UMUM_PREMIUM"}]); await flush();
  old.settle([row("STALE")]); await flush();
  tree = render();
  assert.ok(text(tree).includes("B"));
  assert.ok(!text(tree).includes("STALE"));
  assert.ok(!findButton(tree,"Toggle Premium"));
  rowCheckbox(tree).props.onChange();
  tree = render();
  // Pagination clears selection before new results.
  button(tree,"Selanjutnya").props.onClick(); render();
  requests.shift().settle([row("C")]); await flush();
  tree = render();
  assert.ok(!findButton(tree,"Toggle Premium"));
  rowCheckbox(tree).props.onChange(); tree = render();
  const allowed = button(tree,"Toggle Premium").props.onClick();
  confirm(true); await flush();
  assert.deepEqual(patches, [{userIds:["C"], action:"togglePremium"}]);
  requests.shift().settle([row("C")]); await allowed;
  tree = render();
  assert.ok(!findButton(tree,"Toggle Premium"));
  console.log("PASS: actual page handlers discard old response, invalidate confirmation, clear page selections, submit visible IDs only");
} finally { globalThis.fetch = oldFetch; }
