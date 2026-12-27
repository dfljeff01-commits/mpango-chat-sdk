// Run only from the dedicated, pinned control clone. Fetch and local records only. Never publishes.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const desk=join(root,'coordination','desk.mjs');
const repo='dfljeff01-commits/mpango-chat-sdk';
const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd:root,encoding:'utf8',stdio:'pipe'}).trimEnd();
const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const hash=text=>createHash('sha256').update(text).digest('hex');
const print=value=>console.log(JSON.stringify(value,null,2));
const fields=['id','candidate','tree','result','summary','checks','limitations'];
function validate(body,j,tree){
  check(body&&Object.keys(body).sort().join()===fields.slice().sort().join(),'Report fields must match the template');
  check(body.id===j.id&&body.candidate===j.MJ.commit&&body.tree===tree,'Wrong candidate, tree or round');
  check(['OBSERVED','FINDING','LIMITED'].includes(body.result),'Choose OBSERVED, FINDING or LIMITED');
  for(const name of fields.slice(4)){
    const v=body[name];
    check(typeof v==='string'&&v.trim()&&v.length<2300&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v),'Missing or oversized report field');
    check(!/(?:[a-z]:[\\/]|\/(?:Users|home|root|tmp)\/|[\w.+-]+@[\w.-]+\.[a-z]+|PRIVATE KEY|gh[pousr]_|github_pat_|sk-[a-z0-9_-]{12}|bearer\s+\S+|(?:password|token|secret|cookie)\s*[:=])/i.test(v),'Remove private data before submission');
  }
}
function main(){
  const [action='poll',file]=process.argv.slice(2);
  check(action==='poll'||action==='report'&&file,'Use poll or report PATH');
  check(git('hash-object','--no-filters',desk)==='10eea16878aeec24a7ba15ad4c4aa1c53c55bd53','Wrong pinned desk');
  check(!git('status','--porcelain','--untracked-files=all'),'Use a clean pinned control clone');
  // desk verifies the CTO signature, monotonic sequence, reached claims and candidate trees.
  const state=JSON.parse(execFileSync(process.execPath,[desk,'status'],{cwd:root,encoding:'utf8',timeout:300000,maxBuffer:8388608,stdio:'pipe'}));
  const data=git('show',state.dispatch+':coordination/queue.json')+'\n';
  const lock=read(join(root,'.git','chat-desk','last.json'));
  check(state.sequence>=16&&lock.sequence===state.sequence&&lock.hash===hash(data),'Unverified or stale snapshot');
  const q=JSON.parse(data),a=q.audit,flow=state.flow;
  const common={role:'CODEX-L',dispatch:state.dispatch,sequence:state.sequence,flow:flow?.state};
  if(q.pause||!q.program?.enabled||!a?.enabled||a.role!==common.role||a.version!==1||a.program!==flow?.program||flow.state==='PAUSED')
    return print({...common,state:'STOP'});
  check(q.repository===repo&&a.program===q.program.id,'Wrong repository or program');
  const jobs=state.jobs.filter(j=>j.id.startsWith(a.program+'-'));
  const j=jobs.filter(x=>x.MJ.state==='DONE'&&x.LEE.state!=='FAIL').at(-1);
  if(!j)return print({...common,state:flow.state==='RUNNING'?'WAIT':'STOP',current:flow.current});
  const stage=q.program.stages.find(s=>j.id.startsWith(a.program+'-'+s.id+'-r'));
  check(stage&&Array.isArray(a.tasks[stage.id]),'No signed observer task for stage');
  const candidate=j.MJ.commit,tree=git('rev-parse',candidate+'^{tree}');
  const branch='chat/evidence/codex-l/'+j.id+'/'+candidate;
  const ref='refs/remotes/origin/'+branch;
  const item={...common,id:j.id,candidate,tree,branch,lee:j.LEE.state,receipt:j.LEE.commit};
  const path=join(root,'.git','chat-desk','codex-l-'+j.id+'-'+candidate+'.json');
  const remote=git('for-each-ref','--format=%(refname) %(objectname)',ref).split('\n').find(line=>line.startsWith(ref+' '))?.split(' ')[1];
  const seen=path+'.seen';
  if(existsSync(seen))check(remote===readFileSync(seen,'utf8'),'Previously seen evidence changed or disappeared');
  if(remote){
    check(git('show','-s','--format=%P',remote)===candidate&&git('rev-parse',remote+'^{tree}')===tree,'Evidence parent or tree mismatch');
    const msg=JSON.parse(git('show','-s','--format=%B',remote));
    check(msg.v===1&&msg.role===common.role&&msg.program===a.program,'Unexpected evidence metadata');
    validate(msg.report,j,tree);
    if(!existsSync(seen))writeFileSync(seen,remote,{flag:'wx'});
    if(existsSync(path))check(JSON.stringify(read(path))===JSON.stringify(msg),'Remote differs from local record');
    return print({...item,state:existsSync(path)?'RECORDED':'EXISTING_UNVERIFIED',evidence:remote});
  }
  if(action==='poll'&&!existsSync(path))return print({...item,state:'REVIEW',purpose:a.purpose,rules:a.rules,task:a.tasks[stage.id],
    compare:j.id===a.program+'-'+q.program.stages[0].id+'-r1'?a.baseline:j.MJ.target,
    template:{id:j.id,candidate,tree,result:'',summary:'',checks:'',limitations:''}});
  if(action==='report'){
    const report=read(file);validate(report,j,tree);
    const msg={v:1,role:common.role,program:a.program,dispatch:state.dispatch,report};
    if(!existsSync(path))writeFileSync(path,JSON.stringify(msg)+'\n',{flag:'wx',mode:0o600});
    else check(JSON.stringify(read(path).report)===JSON.stringify(report),'Local record differs, preserve original');
  }
  const saved=read(path);
  validate(saved.report,j,tree);
  check(saved.v===1&&saved.role===common.role&&saved.program===a.program&&/^[0-9a-f]{40}$/.test(saved.dispatch)&&Object.keys(saved).sort().join()==='dispatch,program,report,role,v','Unexpected local record');
  print({...item,state:'LOCAL_REPORT',path,create_commit:{repository_full_name:repo,parent_sha:candidate,tree_sha:tree,message:JSON.stringify(saved)}});
}
try{main()}catch(err){console.error(err.status!=null?'Verification failed. Check pinned clone, network and signed queue.':err instanceof SyntaxError?'Invalid JSON':err.message);process.exitCode=1}
