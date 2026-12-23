import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const {prepareRuntimeExports}=createRequire(import.meta.url)('../../apps/api/prepare-runtime-exports.cjs');
function fixture(t, exports){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'loyalty-runtime-exports-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const packages=path.join(root,'packages'),pkg=path.join(packages,'core');fs.mkdirSync(path.join(pkg,'dist'),{recursive:true});
 fs.writeFileSync(path.join(pkg,'package.json'),JSON.stringify({name:'@fixture/core',type:'module',main:'./dist/index.js',exports}));
 fs.mkdirSync(path.join(root,'node_modules','@fixture'),{recursive:true});fs.symlinkSync(pkg,path.join(root,'node_modules','@fixture','core'));
 return {root,packages,pkg,read:()=>JSON.parse(fs.readFileSync(path.join(pkg,'package.json'),'utf8'))};
}
test('repairs production root and receipt-calendar imports without any source files',t=>{
 const f=fixture(t,{'.':'./src/index.ts','./receipt-calendar':'./src/receipt-calendar.ts'});
 fs.writeFileSync(path.join(f.pkg,'dist','index.js'),'export const root=true;');fs.writeFileSync(path.join(f.pkg,'dist','receipt-calendar.js'),'export const calendar=true;');
 const run=()=>spawnSync(process.execPath,['--input-type=module','-e','import {root} from "@fixture/core"; import {calendar} from "@fixture/core/receipt-calendar"; if(!root||!calendar)process.exit(1);'],{cwd:f.root,encoding:'utf8'});
 assert.notEqual(run().status,0);prepareRuntimeExports(f.packages);const fixed=run();assert.equal(fixed.status,0,fixed.stderr);
 assert.equal(fs.existsSync(path.join(f.pkg,'src')),false);assert.deepEqual(f.read().exports,{'.':'./dist/index.js','./receipt-calendar':'./dist/receipt-calendar.js'});
});
test('preserves conditional types, existing dist targets, nulls and export patterns',t=>{
 const f=fixture(t,{'.':{types:'./src/index.ts',import:'./src/index.ts'},'./manifest':'./package.json','./blocked':null,'./features/*':['./src/features/*.ts']});
 fs.writeFileSync(path.join(f.pkg,'dist','index.js'),'export {};');fs.writeFileSync(path.join(f.pkg,'dist','index.d.ts'),'export {};');
 prepareRuntimeExports(f.packages);assert.deepEqual(f.read().exports,{'.':{types:'./dist/index.d.ts',import:'./dist/index.js'},'./manifest':'./package.json','./blocked':null,'./features/*':['./dist/features/*.js']});
 prepareRuntimeExports(f.packages);assert.equal(f.read().exports['.'].import,'./dist/index.js');
});
test('fails the image build when a compiled export is missing',t=>{
 const f=fixture(t,{'.':'./src/missing.ts'});assert.throws(()=>prepareRuntimeExports(f.packages),/Missing production export @fixture\/core: .\/dist\/missing.js/);assert.equal(f.read().exports['.'],'./src/missing.ts');
});
