"use strict";
const $=id=>document.getElementById(id), fields=['title','brief','draft','book','cast','lore','recap','voice','temp','cap','auto'];
const defaults={title:'Untitled',voice:'Write novel prose only. Direct every character independently, with distinct voices, motives and knowledge. Stay in the requested moment. Let dialogue and concrete details carry the tension. Avoid recaps, clichés and abrupt time jumps.',temp:1.05,cap:2048,auto:false};
let db=JSON.parse(localStorage.getItem('desk-v1')||'{"novels":{}}'), current, endpoint='',token='',busy=false,job='',cloud=false;
const uid=()=>crypto.randomUUID(),words=s=>(s.trim().match(/\S+/g)||[]).length;
function msg(t){$('notice').textContent=t;$('status').textContent=t.slice(0,65)}
function panel(name){for(const b of document.querySelectorAll('nav button')){let selected=b.dataset.tab===name;b.classList.toggle('active',selected);$(b.dataset.tab).hidden=!selected}document.querySelector('aside').classList.remove('show')}
function render(){
 $('count').textContent=words(current.draft)+' words';$('total').textContent=words(current.book)+' words';
 $('heat').value=Number(current.temp).toFixed(2);$('limit').value=current.cap;
 $('stats').textContent=words(current.book)+' manuscript words · '+current.lore.split('\n').filter(x=>x.trim()).length+' lore entries';
 $('number').textContent='DRAFT SPACE   /   '+(current.book?'IN PROGRESS':'OPENING SCENE');
 $('undo').disabled=busy||!current.previous;
 $('storage').textContent=current.remote?'Drive linked. Manual edits save here first. Use Save to Drive to sync.':'Saved in this browser. Export a backup before clearing site data.';
}
function persist(){
 current.dirty=true;render();
 try{localStorage.setItem('desk-v1',JSON.stringify(db));$('status').textContent='Saved locally'}catch{msg('Storage full. Export a backup immediately.')}
}
function list(){
 $('projects').replaceChildren();
 for(const [id,p] of Object.entries(db.novels)){
 let b=document.createElement('button');b.textContent=p.title||'Untitled';b.classList.toggle('active',id===db.id);b.onclick=()=>{if(!busy)select(id)};$('projects').append(b)}
}
function select(id){
 db.id=id;current=db.novels[id];
 for(const k of fields){let el=$(k);el[k==='auto'?'checked':'value']=current[k]}
 list();panel('Scene');persist();
}
function create(src=defaults,remote=''){
 if(busy)return;
 let p={remote};for(const k of fields){let val=src[k]??defaults[k]??'';p[k]=k==='auto'?val===true:k==='cap'?Math.min(16384,Math.max(256,Number(val)||2048)):k==='temp'?Math.min(1.5,Math.max(.3,Number(val)||1.05)):String(val)}
 let id=uid();db.novels[id]=p;select(id);
}
for(const k of fields)$(k).oninput=()=>{current[k]=k==='auto'?$(k).checked:['temp','cap'].includes(k)?Number($(k).value):$(k).value;persist();if(k==='title')list()};
function data(){return Object.fromEntries(fields.map(k=>[k,current[k]]))}
function download(txt,ext){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/plain;charset=utf-8'}));a.download=(current.title||'Novel')+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('exporter').onclick=()=>download(JSON.stringify(data(),null,2),'.storydesk.json');
$('txt').onclick=()=>download(current.book,'.txt');
$('importer').onclick=()=>$('file').click();
$('file').onchange=async e=>{try{let p=JSON.parse(await e.target.files[0].text());if(typeof p.book!=='string')throw Error();create(p)}catch{msg('Choose a StoryDesk project JSON.')}e.target.value=''};
$('newProject').onclick=()=>{create();$('title').select()};
$('edit').onclick=()=>panel('Memory');
$('reset').onclick=()=>{for(let k of ['voice','temp','cap'])$(k).value=current[k]=defaults[k];persist()};
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>panel(b.dataset.tab);
$('menu').onclick=()=>document.querySelector('aside').classList.add('show');
document.addEventListener('click',e=>{if(!e.target.closest('aside,#menu'))document.querySelector('aside').classList.remove('show')});
$('close').onclick=()=>$('modal').close();
function modal(title,body){$('heading').textContent=title;$('options').innerHTML=body;$('modal').showModal()}
async function api(action,payload={}){
 let r=await fetch(endpoint+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(50000)});
 if(!r.ok)throw Error('Bridge '+r.status+' · '+(await r.text()).slice(0,150));return r.json()
}
function connect(){
 modal('Connect model','<p>Start the Python bridge on your GPU. Use this exact website origin in the bridge.</p><code id="origin"></code><label>Trusted bridge URL<input id="url" placeholder="https://…"></label><label>Session key<input id="key" autocomplete="off" type="password"></label><p>Generation sends scene instructions and memory to this host. Drive sync sends the whole project. The key stays in this tab until reload.</p><button class="primary" id="test">Test & connect</button><button id="disconnect">Disconnect</button><p id="error"></p>');
 $('origin').textContent=location.origin;$('url').value=endpoint;
 $('disconnect').onclick=()=>{endpoint=token='';cloud=false;$('model').textContent='○　Connect model →';$('modal').close();msg('Disconnected')};
 $('test').onclick=async()=>{
 try{let u=new URL($('url').value.trim());if(u.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(u.hostname))throw Error('Use HTTPS.');
 endpoint=u.origin;token=$('key').value.trim();let r=await api('health');if(!r.model)throw Error('Unexpected server');cloud=r.drive;$('model').textContent='● '+r.model;$('modal').close();msg(cloud?'Model and Drive connected':'Model connected · browser storage only')}
 catch(e){endpoint=token='';cloud=false;$('model').textContent='○　Connect model →';$('error').textContent=e.message+' Check URL, origin and key.'}}
}
$('connect').onclick=$('model').onclick=connect;
function lock(on){
 busy=on;for(const e of document.querySelectorAll('button,input,textarea'))if(!['stop','menu','exporter'].includes(e.id)&&!e.dataset.tab)e.disabled=on;
 $('stop').hidden=!on||!job;render()
}
async function sync(){
 let r=await api('save',{id:current.remote,project:data()});current.remote=r.id;persist();msg('Saved to Google Drive')
}
async function guarded(fn){
 if(!endpoint)return connect();if(busy)return;
 try{lock(true);await fn()}catch(e){msg(e.message+' · Local copy retained.')}finally{job='';lock(false)}
}
$('sync').onclick=()=>guarded(sync);
$('openDrive').onclick=()=>guarded(async()=>{
 let r=await api('list');modal('Google Drive','<p>Select a project. Existing local projects stay in this browser.</p>');
 if(!r.files.length)$('options').append('No saved novels yet.');
 for(let f of r.files){let b=document.createElement('button');b.textContent=f.name;b.onclick=async()=>{
 $('modal').close();let id=Object.keys(db.novels).find(k=>db.novels[k].remote===f.id);
 if(id&&!confirm('Load the Drive version? Your current local version will remain as a separate copy.'))return;
 let p;await guarded(async()=>{p=await api('read',{id:f.id})});if(p){if(id)db.novels[id].remote='';create(p,f.id)}
 };$('options').append(b)}
});
async function run(mode){
 if(mode==='rewrite'&&!current.draft)return msg('Write a draft first.');
 if(mode==='write'&&!current.brief.trim())return msg('Enter a scene direction first.');
 if(mode==='summary'&&!current.book)return msg('Accept a scene first.');
 await guarded(async()=>{
 let summary=mode==='summary', prior=current.draft;
 job=uid();msg('Preparing prompt…');
 let input=data();input.book=input.book.slice(-32000);if(mode!=='rewrite')input.draft='';
 await api('start',{mode,project:input,id:job});lock(true);
 while(true){
 let r=await api('progress',{id:job});
 if(r.text&&!summary){current.previous=prior;current.draft=$('draft').value=r.text;$('draft').scrollTop=$('draft').scrollHeight;persist()}
 if(r.error)throw Error(r.error);
 if(r.done){
 if(summary&&r.text&&!r.stopped){current.recap=$('recap').value=r.text;persist()}
 if(cloud&&current.remote)await sync();
 msg((r.stopped?'Stopped':r.limited?'Token limit reached':'Complete')+' · '+r.tokens+' tokens'+(cloud&&current.remote?' · Drive saved':''));break}
 $('status').textContent='Generating · '+words(r.text)+' words';await new Promise(resolve=>setTimeout(resolve,950))
 }
 })
}
$('stop').onclick=()=>api('stop',{id:job}).catch(e=>msg(e.message));
for(let [id,m] of Object.entries({generate:'write',continue:'continue',rewrite:'rewrite',summarize:'summary'}))$(id).onclick=()=>run(m);
$('undo').onclick=()=>{[current.previous,current.draft]=[current.draft,current.previous];$('draft').value=current.draft;persist()};
$('accept').onclick=async()=>{
 if(!current.draft.trim())return msg('Add a draft first.');
 current.book=$('book').value=[current.book.trimEnd(),current.draft.trim()].filter(Boolean).join('\n\n');
 current.previous=current.draft=current.brief=$('brief').value=$('draft').value='';persist();
 if(cloud&&current.remote)await guarded(sync);
 if(current.auto)await run('summary')
};
if(db.novels[db.id])select(db.id);else create();
