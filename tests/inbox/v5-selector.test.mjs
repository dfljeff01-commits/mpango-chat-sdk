import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controlledSelector, decideReply, memberIntent } from '../../server/inbox/assistant.mjs';

test('V5 member selector receives an opaque slot, not evidence fields, and can only select that slot',async()=>{
  const row={id:'fictional-org:account',answer:'Fictional help',source:'Synthetic source',version:2};
  const seen=[];
  const infer=controlledSelector((slots,signal)=>{seen.push({slots,aborted:signal.aborted});return slots[0];});
  assert.deepEqual(await decideReply([row],{infer,minimal:true}),{
    kind:'answer',entryId:row.id,text:row.answer,source:row.source,version:row.version});
  assert.deepEqual(seen,[{slots:['slot-1'],aborted:false}]);
  assert.deepEqual(await decideReply([row],{infer:()=>row.id,minimal:true}),{kind:'fallback'});
  assert.deepEqual(await decideReply([row],{infer:()=>{throw Error('test');},minimal:true}),{kind:'fallback'});
  let signal;
  assert.deepEqual(await decideReply([row],{infer:ctx=>{signal=ctx.signal;return new Promise(()=>{});},minimal:true,timeoutMs:10}),{kind:'fallback'});
  assert.equal(signal.aborted,true);
  assert.deepEqual(await decideReply([row,{...row,id:'second'}],{infer,minimal:true}),{kind:'fallback'});
  assert.equal(seen.length,1);
});

test('V5 local intent boundaries distinguish ordinary instructions from requests for data or actions',()=>{
  for(const q of ['How do I find the order list?','Ninawezaje kuona maagizo?'])assert.equal(memberIntent(q),'guide');
  for(const q of ['HOW MUCH does Sample Shop owe?','Order status','Angalia salio langu','Futa agizo','Order 100'])assert.equal(memberIntent(q),'data');
  for(const q of ['Balances?','Msaada'])assert.equal(memberIntent(q),'clarify');
});
