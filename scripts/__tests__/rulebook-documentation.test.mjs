import assert from 'node:assert/strict';
import test from 'node:test';
import {planOperations,validateManifest,lockAndRecheckArticle} from '../refresh-documentation-cms.mjs';
const old={vi:{title:'Known original'},en:{title:'Known original'}};
const next={vi:{title:'V2 policy'},en:{title:'V2 policy'}};
const update={audience:'ADMIN',slug:'roles-permissions',expectedOldContent:old,nextArticle:{audience:'ADMIN',slug:'roles-permissions',content:next}};
const retired={audience:'ADMIN',slug:'projects',expectedOldContent:old};
const inserted={audience:'ADMIN',slug:'program-book',status:'PUBLISHED',sortOrder:10,imageData:null,content:next};
const manifest={schemaVersion:1,policy:'RULEBOOK_V2',baselineCommit:'a'.repeat(40),updates:[update],unpublish:[retired],insertMissing:[inserted]};
const row=(slug,content=old)=>({id:slug,audience:'ADMIN',slug,status:'PUBLISHED',content,imageData:'data:image/png;base64,original'});

test('updates exact defaults, archives retired guides and preserves all uploaded media',()=>{
 const screenshots=[{step:1,imageData:'data:image/png;base64,private-upload',caption:{vi:'Caption',en:'Caption'}}];
 const current=row(update.slug,{...old,screenshots});
 const plan=planOperations(manifest,[current,row(retired.slug)]);
 assert.equal(plan.update.length,1);assert.equal(plan.unpublish.length,1);assert.equal(plan.insert.length,1);
 assert.deepEqual(plan.update[0].content,{...next,screenshots});assert.equal(plan.update[0].row.imageData,current.imageData);
 assert.deepEqual(current.content,{...old,screenshots});
});

test('preserves authored text even when its slug matches a default or a retired guide',()=>{
 const authored={...old,vi:{title:'Company authored policy'}};
 const plan=planOperations(manifest,[row(update.slug,authored),row(retired.slug,authored),row(inserted.slug,authored)]);
 assert.equal(plan.update.length,0);assert.equal(plan.unpublish.length,0);assert.equal(plan.insert.length,0);assert.equal(plan.skipped.length,3);
});

test('accepts only exact committed default revisions, preserving authored variants',()=>{
 const variant={vi:{title:'Earlier committed default'},en:old.en};
 const m={...manifest,updates:[{...update,expectedOldVariants:[{commit:'b'.repeat(40),content:variant}]}]};
 validateManifest(m);
 const plan=planOperations(m,[row(update.slug,variant)]);assert.equal(plan.update.length,1);assert.deepEqual(plan.update[0].expectedOldContent,variant);
 const authored={...variant,en:{title:'Authored detail'}};assert.equal(planOperations(m,[row(update.slug,authored)]).update.length,0);
});

test('rejects edits outside the reviewed V2 scope and malformed revision provenance',()=>{
 assert.throws(()=>validateManifest({...manifest,updates:[{...update,slug:'unrelated-company-guide'}]}),/allowlist/);
 assert.throws(()=>validateManifest({...manifest,updates:[{...update,expectedOldVariants:[{commit:'not-a-commit',content:old}]}]}),/provenance/);
});

test('replaying a completed refresh makes no changes',()=>{
 const plan=planOperations(manifest,[row(update.slug,next),{...row(retired.slug),status:'DRAFT'},row(inserted.slug,next)]);
 assert.equal(plan.update.length,0);assert.equal(plan.unpublish.length,0);assert.equal(plan.insert.length,0);
});

test('aborts if a company edits a guide after refresh planning',async()=>{
 const tx={$queryRawUnsafe:async()=>[{id:'guide'}],documentationArticle:{findFirst:async()=>row(update.slug,{vi:{title:'New concurrent edit'}})}};
 await assert.rejects(lockAndRecheckArticle(tx,'test-program',row(update.slug),old),/changed after planning/);
});
