const api = async (path, body) => {
  const response = await fetch('/api/'+path, body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  if(!response.ok) throw Error(response.status===403?'Access changed. Reload to check permissions.':response.status===429?'Please wait a minute before posting again.':'Request failed. Check the connection and try again.');
  return response.json();
};
const me=await api('me');
const owner=me.role==='Owner';
const host=document.createElement('div');
(document.querySelector('#team-tools') || document.querySelector('header')).append(host);
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{font:13px/1.45 system-ui;margin-left:auto} *{box-sizing:border-box}
nav,.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}nav{gap:5px}
button,input,textarea,select{font:inherit;color:inherit;border:1px solid #d7dce5;border-radius:7px;background:white;padding:8px 11px;min-width:0}
button{cursor:pointer;font-weight:550}button:hover{background:#edf1fc}button:disabled{opacity:.55;cursor:wait}nav button{color:var(--text);background:var(--surface);border-color:var(--border);font-size:12px;padding:6px 9px}
dialog{padding:24px;width:min(540px,94vw);max-height:88dvh;color:#202937;background:white;border:0;border-radius:16px;box-shadow:0 24px 90px #08163640}dialog::backdrop{background:#101b3166;backdrop-filter:blur(3px)}
h2{font-size:21px;margin:0;letter-spacing:-.5px}h3{font-size:14px;margin:24px 0 10px}p,small{display:block;color:#566477;overflow-wrap:anywhere}p{margin:7px 0 16px}small{font-size:12px;margin-top:3px}.grow,input{flex:1;min-width:130px;overflow-wrap:anywhere}article{padding:14px 0;border-top:1px solid #e4e8ef}textarea{width:100%;resize:vertical;margin:10px 0 4px}form{background:#f5f7fb;border-radius:12px;padding:14px}form button{color:white;background:#354dc1;border-color:#354dc1}form button:hover{background:#273c9d}article button{font-size:12px}.note{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:8px}.danger,[role=alert]{color:#a33128}[role=status]{color:#15654b}output{display:block;margin-top:10px}strong{font-size:13px}select:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #9db4ff;outline-offset:2px}
</style><nav aria-label="Team"></nav><dialog aria-labelledby="heading"><div class="row"><h2 id="heading" class="grow"></h2><button id="close">Close</button></div><p id="identity"></p><section></section><output role="status"></output><h3></h3><div id="list"></div></dialog>`;
const $=s=>root.querySelector(s), dialog=$('dialog'),section=$('section'),list=$('#list');
const add=(parent,tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;};
const button=(parent,text,action,cls)=>{const b=add(parent,'button',text,cls);b.type='button';b.onclick=action;return b;};
const report=(text,error=false)=>{const out=$('output');out.setAttribute('role',error?'alert':'status');out.textContent=text;};
$('#close').onclick=()=>dialog.close();
dialog.onkeydown=e=>e.stopPropagation();
$('#identity').textContent=`${me.login} · ${me.role}`;
let people=false,version=0;
async function update(path,body,message,onSuccess){
 const v=version;
 root.querySelectorAll('section button, article button,article select').forEach(n=>n.disabled=true);
 try{await api(path,body);if(v!==version)return;onSuccess?.();report(message);await refresh();}
 catch(e){if(v===version)report(e.message,true);}
 finally{if(v===version)root.querySelectorAll('section button, article button,article select').forEach(n=>n.disabled=false);}
}
async function refresh(){
 const v=version, rows=await api(people?'people':'feedback');if(v!==version)return;
 list.replaceChildren();
 $('h3').textContent=people?`Members (${rows.length})`:me.role==='Engineer'?'My feedback':'Team inbox · latest 100';
 if(!rows.length)add(list,'p','No feedback yet.');
 for(const row of rows){
  const card=add(list,'article',''),line=add(card,'div','','row'),info=add(line,'div','','grow');
  if(people){
   add(info,'strong',row.login);
   if(row.role==='Owner'){add(line,'small','Owner · you');continue;}
   add(info,'small',row.lastSeen?`Last opened ${row.lastSeen} UTC`:'Not opened yet');
   const select=add(line,'select','');select.setAttribute('aria-label','Role for '+row.login);
   for(const r of ['Engineer','Reviewer'])select.add(new Option(r,r,false,r===row.role));
   select.onchange=()=>{const role=select.value;select.value=row.role;update('people',{login:row.login,role},'Role updated.');};
   button(line,'Remove',()=>{if(confirm(`Remove access for ${row.login}?`))update('people',{login:row.login,role:'Remove'},'Access removed.');},'danger');
  }else{
   add(info,'strong',`#${row.id} · ${row.kind} · ${row.resolved?'Resolved':'Open'}`);
   add(info,'small',`${row.author} · ${row.created} UTC`);
   if(me.role!=='Engineer')button(line,row.resolved?'Reopen':'Resolve',()=>update('resolve',{id:row.id,resolved:!row.resolved},'Status updated.'));
   add(card,'div',row.message,'note');if(row.context)add(card,'small',row.context);
  }
 }
}
function openPanel(mode){
 version++;people=mode;report('');list.replaceChildren();$('h3').textContent='Loading…';
 $('#heading').textContent=people?'People & Access':'Feedback';
 section.innerHTML=people?`<form><div class="row"><input aria-label="Tailscale email" type="email" required maxlength="254" placeholder="Tailscale sign-in email"><select aria-label="Role"><option>Engineer</option><option>Reviewer</option></select><button>Add</button></div><small>Engineers can use the viewer and send feedback. Reviewers can also see and resolve all feedback.</small></form><p>Members need Tailscale access to this device. Adding an email does not send an invitation.</p><button id="copy">Copy app link</button>`:
 `<form><select aria-label="Feedback type"><option>Issue</option><option>Suggestion</option><option>Question</option></select><textarea aria-label="Feedback note" required rows="4" maxlength="2000" placeholder="What happened, or what would you change?"></textarea><small id="context"></small><small>Visible to you, the owner and reviewers. Leave out confidential details.</small><br><button>Send feedback</button></form>`;
 const context=['step-status','clock','style'].map(id=>{const n=document.getElementById(id);return n?.value||n?.textContent;}).filter(Boolean).join(' · ').slice(0,240);
 if(people)$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/');report('Link copied.');}catch{report(location.origin+'/');}};
 else $('#context').textContent=context;
 $('form').onsubmit=e=>{e.preventDefault();const value=$('select').value;
  if(people)return update('people',{login:$('input').value.trim(),role:value},'Access saved.',()=>{$('input').value='';});
  const message=$('textarea').value.trim();if(!message)return report('Enter a note first.',true);
  update('feedback',{message,kind:value,context},'Feedback sent.',()=>{$('textarea').value='';});
 };
 dialog.showModal();refresh().catch(e=>report(e.message,true));
}
if(owner)button($('nav'),'People & Access',()=>openPanel(true));
button($('nav'),'Feedback',()=>openPanel(false));
