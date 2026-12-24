// Test-only canonical identity from repository source; no auth or persistence.
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const exports={};
const {outputText}=ts.transpileModule(readFileSync(new URL("../../lib/buku/book-editions.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
runInNewContext(outputText,{exports,require(name){throw Error("Unexpected import "+name);}});
export const exactFixtureSku= value=>typeof value==="string"&&exports.identitasEdisiBuku(value)?.kodeBuku===value;
