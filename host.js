const $=id=>document.getElementById(id);
let token='',state=null,busy=false,editorKey='',dirty=false;
const KEY='loreless-host-v03';const LAST='loreless-last-campaign';
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch{return false}},remove(k){try{localStorage.removeItem(k)}catch{}}};
const status=t=>{$('status').textContent=t};
async function api(path,body){const r=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok){let e;try{e=await r.json()}catch{}if(r.status===401){storage.remove(KEY);token='';state=null;$('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=true;$('forget').hidden=true;$('token').value='';}throw Error(r.status===401?'Access code rejected. Enter the current host code.':e?.error||'HTTP '+r.status)}return r}
async function json(path,body){return (await api(path,body)).json()}
function render(){if(state.phase==='lobby'){renderLobby();return}$('lobby').hidden=true;editorKey='';dirty=false;const previous=$('actor').value;$('setup').hidden=true;$('game').hidden=false;$('name').textContent=state.title;$('meta').textContent='Turn '+state.turn+' · '+settingsSummary(state.settings)+' · Campaign ID: '+state.id;$('log').textContent=state.log.map(e=>e.speaker+': '+e.text).join('\n\n');$('actor').replaceChildren(...state.players.flatMap((p,i)=>state.mine.includes(i)?[new Option(p.name,i)]:[]));if(state.mine.includes(Number(previous))&&previous!=='')$('actor').value=previous;$('party').textContent=state.players.map(p=>p.name+' · Level '+p.level+' · HP '+p.hp+'/'+p.max_hp+' · Energy '+p.energy+'/'+p.max_energy+' · XP '+p.xp+' · '+p.gold+' GP\n'+Object.entries(p.attributes).map(([k,v])=>k.slice(0,3).toUpperCase()+' '+v).join(' · ')+'\nSkills: '+(p.skills.join(', ')||'None')+'\n'+p.inventory.join(', ')).join('\n\n');$('resume').value=state.id;if($('remember').checked)storage.set(LAST,state.id);
const claims=$('claims');claims.replaceChildren();state.players.forEach((p,i)=>{const b=document.createElement('button');const mine=state.mine.includes(i),taken=state.claimed.includes(i);b.textContent=p.name+' — '+(mine?'Yours (release)':taken?'Claimed':'Claim character');b.disabled=taken&&!mine;b.onclick=()=>task(async()=>{state=await json('/api/claim',{id:state.id,player:i,release:mine});render();status('Character selection saved')});claims.append(b)});$('chat').textContent=state.chat.map(m=>m.speaker+': '+m.text).join('\n');renderChecks();}
function menu(){$('setup').hidden=false;$('game').hidden=true;$('lobby').hidden=true;editorKey='';dirty=false;settingsKey='';settingsDirty=false}
async function listCampaigns(){const entries=await json('/api/campaigns');const box=$('saved');box.replaceChildren();if(!entries.length){box.textContent='No saved adventures yet.';return}for(const e of entries){const b=document.createElement('button');b.textContent=e.title+' · '+(e.phase==='lobby'?'Open lobby':'Turn '+e.turn)+' · '+e.players.join(', ');b.onclick=()=>task(async()=>{state=await json('/api/campaign/'+encodeURIComponent(e.id));$('live').textContent='';render();status('Campaign loaded')});box.append(b)}}
async function connect(resume=false){
if(!resume){const code=$('token').value.trim();if(!code){status('Enter your host access code');return}await json('/api/login',{code,remember:$('remember').checked});$('token').value='';}
const health=await json('/api/health');if(health.version!=='0.5')throw Error('Update host to v0.5');storage.remove(KEY);$('forget').hidden=false;menu();status('Host connected · '+health.model+' · v0.5'+(!resume&&$('remember').checked?' · persistent login requested':''));await listCampaigns();
const invite=new URLSearchParams(location.search).get('campaign');const last=invite||(resume&&storage.get(LAST));if(last){try{state=await json('/api/campaign/'+encodeURIComponent(last));render();status('Adventure resumed')}catch(e){status(e.message)}}
}
$('forget').onclick=()=>task(async()=>{await json('/api/logout',{});storage.remove(KEY);storage.remove(LAST);state=null;$('token').value='';$('remember').checked=false;$('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=true;$('forget').hidden=true;status('Disconnected on this device')});
$('remember').onchange=()=>{if(!$('remember').checked){storage.remove(KEY);storage.remove(LAST)}};
$('list').onclick=()=>task(listCampaigns);
async function task(fn){if(busy)return;busy=true;for(const id of ['connect','create','load','send','refresh','back','list','forget','chatSend','invite','lobbyInvite','lobbyBack','saveCharacter','readyCharacter','releaseSlot','startAdventure','saveSettings'])$(id).disabled=true;try{await fn()}catch(e){status(e.message)}finally{busy=false;for(const id of ['connect','create','load','send','refresh','back','list','forget','chatSend','invite','lobbyInvite','lobbyBack','saveCharacter','readyCharacter','releaseSlot','startAdventure','saveSettings'])$(id).disabled=false}}

$('connect').onclick=()=>task(()=>connect(false));
$('create').onclick=()=>task(async()=>{state=await json('/api/create',{title:$('title').value,mode:$('mode').value,count:Number($('count').value),settings:readSettings(false)});editorKey='';dirty=false;render();status('Lobby created. Invite your party.')});
$('load').onclick=()=>task(async()=>{state=await json('/api/campaign/'+encodeURIComponent($('resume').value.trim()));$('live').textContent='';render();status('Campaign loaded')});
$('back').onclick=()=>task(async()=>{menu();await listCampaigns()});
$('refresh').onclick=()=>task(async()=>{state=await json('/api/campaign/'+state.id);$('live').textContent='';render();status('Campaign refreshed')});
$('send').onclick=()=>task(async()=>{const action=$('action').value.trim();if(!action)return;if(!state.mine.length)throw Error('Claim a character first');const request={id:state.id,turn:state.turn,player:Number($('actor').value),action,check:$('check').value};$('live').textContent='';status('Dungeon Master is responding…');let complete=false;const r=await api('/api/turn',request);const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='';try{while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});let nl;while((nl=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,nl);buffer=buffer.slice(nl+1);if(!line.trim())continue;const e=JSON.parse(line);if(e.type==='roll')$('live').textContent=e.check+': D20 '+e.value+' '+(e.bonus>=0?'+':'')+e.bonus+' = '+e.total+' (target '+e.dc+') — '+e.outcome+'\n\n';if(e.type==='text')$('live').textContent+=e.text;if(e.type==='error')throw Error(e.error);if(e.type==='done'){state=e.state;complete=true;render();$('live').textContent='';$('action').value='';status('Turn saved')}}if(done)break}}finally{reader.releaseLock()}if(!complete)throw Error('Turn not confirmed. Refresh campaign before retrying.')});

$('remember').checked=true;
task(async()=>{try{await connect(true)}catch(e){status('Sign in to connect, or retry if the host is offline.')}});
$('invite').onclick=()=>task(async()=>{const url=new URL(location.origin+'/');url.searchParams.set('campaign',state.id);try{await navigator.clipboard.writeText(url.href);status('Invitation copied. Send privately to a friend already on your Tailscale network.')}catch{prompt('Copy this private campaign link',url.href)}});
$('chatSend').onclick=()=>task(async()=>{if(!state.mine.length)throw Error('Claim a character first');const text=$('chattext').value.trim();if(!text)return;state=await json('/api/chat',{id:state.id,player:Number($('actor').value),text});$('chattext').value='';render()});
setInterval(()=>{if(busy||!state||($('game').hidden&&$('lobby').hidden))return;task(async()=>{const next=await json('/api/campaign/'+state.id);if(next.revision!==state.revision){state=next;render();status('Party updated')}})},2000);

const editFields={name:'charName',species:'charSpecies',role:'charRole',ability:'charAbility',background:'charBackground',appearance:'charAppearance',ability_attribute:'charAbilityAttr'};
for(const id of Object.values(editFields))$(id).addEventListener('input',()=>{dirty=true});
function renderLobby(){
 $('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=false;
 $('lobbyTitle').textContent=state.title;
 $('lobbySummary').textContent=state.ready.length+'/'+state.players.length+' ready · '+settingsSummary(state.settings);
 $('resume').value=state.id;if($('remember').checked)storage.set(LAST,state.id);
 const slots=$('slots');slots.replaceChildren();
 state.players.forEach((p,i)=>{
 const row=document.createElement('fieldset');const label=document.createElement('legend');
 label.textContent='Slot '+(i+1)+' · '+(state.mine.includes(i)?'You':state.claimed.includes(i)?'Joined':'Open');
 row.append(label);const info=document.createElement('p');info.textContent=p.name+' · '+[p.species,p.role,p.ability].filter(Boolean).join(' / ')+' · '+(state.ready.includes(i)?'Ready':'Not ready');row.append(info);
 if(!state.claimed.includes(i)&&!state.mine.length){const b=document.createElement('button');b.textContent='Join this slot';b.onclick=()=>task(async()=>{state=await json('/api/lobby/slot',{id:state.id,player:i});editorKey='';dirty=false;render()});row.append(b)}
 slots.append(row);
 });
 const index=state.mine[0];$('editor').hidden=index===undefined;
 if(index!==undefined){const key=state.id+':'+index;if(key!==editorKey||!dirty){for(const [k,id] of Object.entries(editFields))$(id).value=state.players[index][k]||'';loadSheet(state.players[index]);editorKey=key;dirty=false}}
 renderSettings();
 $('startAdventure').hidden=!state.is_host;
 $('startAdventure').textContent=state.ready.length===state.players.length?'Start adventure':'Start adventure (waiting for ready players)';
}
async function saveCharacter(ready){
 if(state.mine[0]===undefined)throw Error('Join a slot first');
 const fields=Object.fromEntries(Object.entries(editFields).map(([k,id])=>[k,$(id).value]));
 state=await json('/api/lobby/character',{id:state.id,player:state.mine[0],ready,...fields,...readSheet()});dirty=false;render();status(ready?'Character ready':'Character saved');
}
$('saveCharacter').onclick=()=>task(()=>saveCharacter(false));
$('readyCharacter').onclick=()=>task(()=>saveCharacter(true));
$('releaseSlot').onclick=()=>task(async()=>{state=await json('/api/lobby/slot',{id:state.id,player:state.mine[0],release:true});editorKey='';dirty=false;render()});
$('startAdventure').onclick=()=>task(async()=>{if(dirty||settingsDirty)throw Error('Save your character and DM settings first');state=await json('/api/lobby/start',{id:state.id});render();status('Adventure started')});
$('lobbyBack').onclick=()=>task(async()=>{menu();await listCampaigns()});
$('lobbyInvite').onclick=()=>task(async()=>{const url=new URL(location.origin+'/');url.searchParams.set('campaign',state.id);try{await navigator.clipboard.writeText(url.href);status('Lobby invitation copied')}catch{prompt('Copy private invitation',url.href)}});

const settingFields={tone:['mode','lobbyTone'],chaos:['chaos','lobbyChaos'],difficulty:['difficulty','lobbyDifficulty'],freedom:['freedom','lobbyFreedom'],length:['length','lobbyLength'],custom:['custom','lobbyCustom']};
let settingsDirty=false,settingsKey='';
function readSettings(lobby){return Object.fromEntries(Object.entries(settingFields).map(([k,ids])=>[k,k==='chaos'?Number($(ids[+lobby]).value):$(ids[+lobby]).value]))}
function settingsSummary(s){return s.tone+' · Chaos '+s.chaos+'/10 · '+s.difficulty+' · '+s.freedom+' · '+s.length}
function renderSettings(){
 $('settingsEditor').hidden=!state.is_host;
 if(!state.is_host)return;
 if(settingsKey!==state.id||!settingsDirty){for(const [k,ids] of Object.entries(settingFields))$(ids[1]).value=state.settings[k];settingsDirty=false;settingsKey=state.id}
}
for(const ids of Object.values(settingFields))$(ids[1]).addEventListener('input',()=>{settingsDirty=true});
$('saveSettings').onclick=()=>task(async()=>{state=await json('/api/lobby/settings',{id:state.id,settings:readSettings(true)});settingsDirty=false;render();status('DM settings saved')});

const attributes=['strength','dexterity','constitution','intelligence','wisdom','charisma'];
const skillMap={Athletics:'strength',Acrobatics:'dexterity',Stealth:'dexterity',Endurance:'constitution',Arcana:'intelligence',Investigation:'intelligence',Perception:'wisdom',Survival:'wisdom',Insight:'wisdom',Persuasion:'charisma',Deception:'charisma',Intimidation:'charisma'};
const mod=n=>Math.floor((n-10)/2);
const signed=n=>n>=0?'+'+n:String(n);
for(const name of Object.keys(skillMap)){
 const label=document.createElement('label'),box=document.createElement('input');
 box.type='checkbox';box.value=name;box.style.width='auto';box.addEventListener('change',()=>{dirty=true;previewSheet()});
 label.append(box,document.createTextNode(' '+name+' ('+skillMap[name]+')'));$('skillsEditor').append(label);
}
function readSheet(){return {attributes:Object.fromEntries(attributes.map(k=>[k,Number($('stat_'+k).value)])),skills:[...$('skillsEditor').querySelectorAll('input:checked')].map(x=>x.value)}}
function previewSheet(){const s=readSheet(),valid=Object.values(s.attributes).sort((a,b)=>a-b).join(',')==='8,10,12,13,14,15';$('statPreview').textContent=(valid?'Valid scores':'Each score must be used once')+' · HP '+(20+2*mod(s.attributes.constitution))+' · Skills '+s.skills.length+'/2';}
function loadSheet(p){for(const k of attributes)$('stat_'+k).value=p.attributes[k];for(const x of $('skillsEditor').querySelectorAll('input'))x.checked=p.skills.includes(x.value);previewSheet()}
for(const k of attributes)$('stat_'+k).addEventListener('change',()=>{dirty=true;previewSheet()});
function checkBonus(p,c){if(c==='Signature ability')return mod(p.attributes[p.ability_attribute])+2+Math.floor((p.level-1)/4);if(c in skillMap)return mod(p.attributes[skillMap[c]])+(p.skills.includes(c)?2+Math.floor((p.level-1)/4):0);return attributes.includes(c)?mod(p.attributes[c]):0}
function renderChecks(){
 const p=state.players[Number($('actor').value)],previous=$('check').value;
 const options=['Unmodified',...attributes,...Object.keys(skillMap),...(p?.ability?['Signature ability']:[]),'Rest'];
 $('check').replaceChildren(...options.map(c=>new Option(c+(p?' ('+signed(checkBonus(p,c))+')':''),c)));
 if(options.includes(previous))$('check').value=previous;
 previewCheck();
}
function previewCheck(){const p=state?.players[Number($('actor').value)],c=$('check').value;$('checkPreview').textContent=!p||!state.mine.length?'Claim a character first':c==='Signature ability'?'Uses '+p.ability+'; costs 2 energy':c==='Rest'?'Successful breather restores 3 energy':'Roll modifier: '+signed(checkBonus(p,c))}
$('actor').onchange=renderChecks;$('check').onchange=previewCheck;
