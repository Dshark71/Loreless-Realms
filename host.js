const $=id=>document.getElementById(id);
let token='',state=null,busy=false,editorKey='',dirty=false,pendingRoll=null;
const KEY='loreless-host-v03';const LAST='loreless-last-campaign';
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch{return false}},remove(k){try{localStorage.removeItem(k)}catch{}}};
const status=t=>{$('status').textContent=t};
async function api(path,body){const r=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok){let e;try{e=await r.json()}catch{}if(r.status===401){storage.remove(KEY);token='';state=null;document.body.classList.remove('in-adventure');$('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=true;$('forget').hidden=true;$('token').value='';}throw Error(r.status===401?'Connect using the host access code and your username.':e?.error||'HTTP '+r.status)}return r}
async function json(path,body){return (await api(path,body)).json()}
function partySend(op,extra={}){return task(async()=>{state=await json('/api/party',{id:state.id,revision:state.revision,op,...extra});render();status('Party updated')})}
function partyRowControls(row,i){const inactive=(state.inactive_players||[]).includes(i),ai=(state.ai_players||[]).includes(i);const add=(label,op)=>{const b=node('button','',label);b.onclick=()=>{if(confirm(label+'?'))partySend(op,{player:i})};row.append(b)};if(inactive)add('Restore slot','restore');else{add(ai?'Make human-controlled':'Make AI-controlled',ai?'human':'ai');add('Deactivate (keep character)','deactivate')}}
function renderPartyManagement(){const box=$('partyManagement');box.hidden=!state.is_host;if(!state.is_host)return;const rows=$('partyManagementRows');rows.replaceChildren();state.players.forEach((p,i)=>{const row=node('div','character-card');row.append(node('strong','',p.name+' · '+((state.inactive_players||[]).includes(i)?'Inactive':(state.ai_players||[]).includes(i)?'AI':state.claimed.includes(i)?'Human':'Unclaimed')));partyRowControls(row,i);rows.append(row)})}
$('lobbyAddPlayer').onclick=()=>partySend('add',{name:$('lobbyNewName').value,ai:$('lobbyNewAI').checked});
$('addPartyPlayer').onclick=()=>partySend('add',{name:$('newPartyName').value,ai:$('newPartyAI').checked});
function humanSend(op,extra={}){return task(async()=>{state=await json('/api/human-dm',{id:state.id,revision:state.revision,op,...extra});render();status('DM action saved')})}
function renderHumanDM(){const panel=$('humanDMPanel');panel.hidden=!state.human_dm||!state.is_host;const pending=state.human_pending; $('humanPending').textContent=pending?state.players[pending.player].name+': '+pending.action:'No pending player action';$('humanRollResult').textContent=pending?.roll?'D20 '+pending.roll.die+' + '+pending.roll.bonus+' = '+pending.roll.total+' vs '+pending.roll.dc+(pending.roll.success?' — success':' — complication'):'';if(pending?.roll){$('humanCheck').value=pending.roll.check;$('humanDC').value=pending.roll.dc}else if(!pending)$('humanCheck').value='No roll';$('humanCheck').disabled=!!pending?.roll;$('humanDC').disabled=!!pending?.roll;$('humanRoll').disabled=!pending||!!pending.roll;$('humanResolve').disabled=!pending;$('humanScene').disabled=!!pending;const ai=(state.ai_players||[]).includes(state.active_player);$('aiTurnPanel').hidden=!state.is_host||!ai;$('aiGenerate').disabled=!!pending;$('aiProposal').textContent=state.ai_proposal?.action||'';$('aiApply').hidden=state.human_dm||!state.ai_proposal;}
$('humanCheck').append(...['No roll','Unmodified','Combat attack','Defend',...attributes,...Object.keys(skillMap)].map(x=>new Option(x,x)));
$('humanScene').onclick=()=>humanSend('scene',{text:$('humanText').value});$('humanLocation').onclick=()=>humanSend('location',{text:$('humanLocationName').value});$('humanRoll').onclick=()=>humanSend('roll',{check:$('humanCheck').value,dc:Number($('humanDC').value)});$('humanResolve').onclick=()=>humanSend('resolve',{check:$('humanCheck').value,dc:Number($('humanDC').value),text:$('humanText').value});
$('aiGenerate').onclick=()=>task(async()=>{state=await json('/api/ai-action',{id:state.id,revision:state.revision});render();status('AI adventurer action generated')});
$('aiApply').onclick=()=>task(()=>submitRoll({id:state.id,turn:state.turn,player:state.ai_proposal.player,action:state.ai_proposal.action,check:state.combat?'Combat attack':'Auto'}));
function renderTraining(){
 const panel=$('trainingPanel'),nav=$('trainingNav');panel.hidden=!(state.training_mode||state.human_dm)||!state.is_host;nav.hidden=!state.is_host;if(panel.hidden)return;
 const targets=$('trainingTarget'),old=targets.value;targets.replaceChildren(new Option('All claimed party members','party'),...state.claimed.map(i=>new Option(state.players[i].name,String(i))));if([...targets.options].some(x=>x.value===old))targets.value=old;
 const items=$('trainingItemList');items.replaceChildren(...Object.keys(state.catalog).sort().map(x=>new Option(x,x)));
 $('trainingLessonCount').textContent=(state.training_lessons||[]).length+' saved reusable lessons';
 const list=$('trainingLessonList');list.replaceChildren();for(const lesson of (state.training_lessons||[]).slice().reverse()){const row=node('div','character-card');row.append(node('strong','',lesson.category),node('p','',lesson.lesson),node('small','','Keywords: '+(lesson.tags||'none')));const b=node('button','','Delete lesson');b.onclick=()=>{if(confirm('Delete this reusable lesson?'))trainingSend('delete_lesson',{lesson_id:lesson.id})};row.append(b);list.append(row)}
 $('trainingBalances').textContent=state.claimed.map(i=>state.players[i].name+': '+state.players[i].gold.toLocaleString()+' GP').join(' · ');
 $('trainingLastDM').textContent=state.log.slice().reverse().find(e=>e.speaker==='Dungeon Master')?.text||'No DM response yet.';
}
function trainingSend(op,extra={}){
 return task(async()=>{if(!(state?.training_mode||state?.human_dm)||!state.is_host)throw Error('Training host only');state=await json('/api/training',{id:state.id,revision:state.revision,op,...extra});if(op==='cancel_roll'){pendingRoll=null;resetDice()}render();status('Instructor operation saved')})
}
const trainTarget=()=> $('trainingTarget').value==='party'?'party':Number($('trainingTarget').value);
const trainAmount=()=>Number($('trainingAmount').value);
$('trainingGold').onclick=()=>{if(confirm('Apply '+trainAmount()+' total GP to '+$('trainingTarget').selectedOptions[0].textContent+'?'))trainingSend('gold',{target:trainTarget(),amount:trainAmount()})};
$('trainingAwardItem').onclick=()=>trainingSend('item',{target:trainTarget(),amount:trainAmount(),item:$('trainingItem').value.trim()});
$('trainingRemoveItem').onclick=()=>{if(confirm('Remove selected items?'))trainingSend('remove_item',{target:trainTarget(),amount:trainAmount(),item:$('trainingItem').value.trim()})};
$('trainingCustomItem').onclick=()=>trainingSend('custom_item',{target:trainTarget(),amount:trainAmount(),item:$('trainingItem').value.trim(),kind:$('trainingKind').value,description:$('trainingDescription').value,rarity:$('trainingRarity').value,price:Number($('trainingPrice').value),power:Number($('trainingPower').value),bonus:Number($('trainingBonus').value)});
$('trainingXP').onclick=()=>trainingSend('xp',{target:trainTarget(),amount:trainAmount()});
$('trainingRestore').onclick=()=>trainingSend('restore',{target:trainTarget()});
$('trainingGuide').onclick=()=>trainingSend('guide',{text:$('trainingText').value});
$('trainingReplace').onclick=()=>{if(confirm('Replace last DM narration without replaying its mechanics?'))trainingSend('replace_narration',{text:$('trainingText').value})};
$('trainingCancel').onclick=()=>trainingSend('cancel_roll');
$('trainingStartCombat').onclick=()=>trainingSend('start_combat',{text:$('trainingEnemies').value,boss:$('trainingBoss').checked});
$('trainingEndCombat').onclick=()=>{if(confirm('End combat without granting rewards?'))trainingSend('end_combat')};
$('trainingQuest').onclick=()=>trainingSend('quest',{item:$('trainingQuestName').value,description:$('trainingObjective').value,status:$('trainingQuestStatus').value,text:$('trainingQuestProgress').value});
$('trainingSaveLesson').onclick=()=>trainingSend('lesson',{lesson:$('trainingLesson').value,category:$('trainingCategory').value,tags:$('trainingTags').value});
function render(){if(state.phase==='lobby'){renderLobby();return}$('lobby').hidden=true;editorKey='';dirty=false;const previous=$('actor').value;$('setup').hidden=true;$('game').hidden=false;$('name').textContent=state.title;$('meta').textContent='Turn '+state.turn+' · '+settingsSummary(state.settings)+' · Campaign ID: '+state.id;$('log').textContent=state.log.map(e=>e.speaker+': '+e.text).join('\n\n');$('actor').replaceChildren(...state.players.flatMap((p,i)=>state.mine.includes(i)?[new Option(p.name,i)]:[]));if(state.mine.includes(Number(previous))&&previous!=='')$('actor').value=previous;$('party').textContent=state.players.map(p=>p.name+' · Level '+p.level+' · HP '+p.hp+'/'+p.max_hp+' · Energy '+p.energy+'/'+p.max_energy+' · XP '+p.xp+' · '+p.gold+' GP\n'+Object.entries(p.attributes).map(([k,v])=>k.slice(0,3).toUpperCase()+' '+v).join(' · ')+'\nSkills: '+(p.skills.join(', ')||'None')+'\n'+p.inventory.join(', ')).join('\n\n');$('resume').value=state.id;if($('remember').checked)storage.set(LAST,state.id);
const claims=$('claims');claims.replaceChildren();state.players.forEach((p,i)=>{const b=document.createElement('button');const mine=state.mine.includes(i),taken=state.claimed.includes(i);b.textContent=p.name+' — '+(mine?'Yours (release)':taken?'Claimed':'Claim character');b.disabled=(taken&&!mine)||(state.inactive_players||[]).includes(i);b.onclick=()=>task(async()=>{state=await json('/api/claim',{id:state.id,player:i,release:mine});render();status('Character selection saved')});claims.append(b);if(state.is_host&&taken&&!(state.ai_players||[]).includes(i)){const release=document.createElement('button');release.textContent='Host: release '+p.name+' (keep character)';release.onclick=()=>{if(confirm('Release '+p.name+' so their player can reclaim them?'))task(async()=>{state=await json('/api/campaign/release',{id:state.id,player:i});render();status('Slot released; character preserved')})};claims.append(release)}});$('chat').textContent=state.chat.map(m=>m.speaker+': '+m.text).join('\n');renderChecks();renderMechanics();renderNarration();renderArt();renderWorld();renderVisuals();renderActiveSettings();renderOracle();renderTraining();renderPartyManagement();renderHumanDM();renderTurn(state.live_turn||{});}
function menu(){stopSpeech();document.body.classList.remove('in-adventure');$('setup').hidden=false;$('game').hidden=true;$('lobby').hidden=true;editorKey='';dirty=false;settingsKey='';settingsDirty=false}
async function listCampaigns(){const entries=await json('/api/campaigns');const box=$('saved');box.replaceChildren();if(!entries.length){box.textContent='No saved adventures yet.';return}for(const e of entries){const b=document.createElement('button');b.textContent=e.title;const info=document.createElement('small');info.textContent=(e.phase==='lobby'?'Open lobby':'Turn '+e.turn)+' · '+e.players.join(', ');b.append(info);b.onclick=()=>task(async()=>{state=await json('/api/campaign/'+encodeURIComponent(e.id));$('live').textContent='';render();status('Campaign loaded')});const row=document.createElement('div');row.className='saved-campaign-row';row.append(b);if(e.can_delete){const del=document.createElement('button');del.type='button';del.className='delete-campaign';del.textContent='Delete';del.setAttribute('aria-label','Delete '+e.title);del.onclick=()=>{if(!confirm('Delete "'+e.title+'" for EVERY player? A recovery copy will remain on the host.'))return;task(async()=>{await json('/api/campaign/delete',{id:e.id,confirm:e.id});if(state?.id===e.id){state=null;menu()}if(storage.get(LAST)===e.id)storage.remove(LAST);await listCampaigns();status('Campaign deleted from active list')})};row.append(del)}box.append(row)}}
async function connect(resume=false){
if(!resume){const code=$('token').value.trim(),name=$('profileName').value.trim();if(!code){status('Enter your host access code');return}if(!name){status('Enter your unique player username');return}await json('/api/login',{code,name,remember:$('remember').checked});if($('remember').checked)storage.set('lr-profile-name',name);$('token').value='';}
const health=await json('/api/health');if(health.version!=='0.24.4')throw Error('Update host to v0.24.4');storage.remove(KEY);$('forget').hidden=false;menu();status('Host connected · '+health.model+' · v0.24.4'+(!resume&&$('remember').checked?' · persistent login requested':''));await listCampaigns();
const invite=new URLSearchParams(location.search).get('campaign');const last=invite||(resume&&storage.get(LAST));if(last){try{state=await json('/api/campaign/'+encodeURIComponent(last));render();status('Adventure resumed')}catch(e){status(e.message)}}
}
$('forget').onclick=()=>task(async()=>{stopSpeech();await json('/api/logout',{});storage.remove(KEY);storage.remove(LAST);storage.remove('lr-profile-name');state=null;$('token').value='';$('remember').checked=false;$('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=true;$('forget').hidden=true;status('Disconnected on this device')});
$('remember').onchange=()=>{if(!$('remember').checked){storage.remove(KEY);storage.remove(LAST)}};
$('list').onclick=()=>task(listCampaigns);
async function task(fn){if(busy)return;busy=true;for(const id of ['connect','create','load','send','refresh','back','list','forget','chatSend','invite','lobbyInvite','lobbyBack','saveCharacter','readyCharacter','releaseSlot','startAdventure','saveSettings','startEncounter','fleeEncounter','recoverCamp','unequipWeapon','unequipArmor'])$(id).disabled=true;try{await fn()}catch(e){status(e.message)}finally{busy=false;for(const id of ['connect','create','load','send','refresh','back','list','forget','chatSend','invite','lobbyInvite','lobbyBack','saveCharacter','readyCharacter','releaseSlot','startAdventure','saveSettings','startEncounter','fleeEncounter','recoverCamp','unequipWeapon','unequipArmor'])$(id).disabled=false;if(state?.phase==='active'&&!$('game').hidden)renderTurn(currentLive)}}

$('connect').onclick=()=>task(()=>connect(false));
$('create').onclick=()=>task(async()=>{state=await json('/api/create',{title:$('title').value,mode:$('mode').value,count:Number($('count').value),settings:readSettings(false)});editorKey='';dirty=false;render();status('Lobby created. Invite your party.')});
$('load').onclick=()=>task(async()=>{state=await json('/api/campaign/'+encodeURIComponent($('resume').value.trim()));$('live').textContent='';render();status('Campaign loaded')});
$('back').onclick=()=>task(async()=>{menu();await listCampaigns()});
$('refresh').onclick=()=>task(async()=>{state=await json('/api/campaign/'+state.id);$('live').textContent='';render();status('Campaign refreshed')});
async function submitRoll(request){$('live').textContent='';status('Dungeon Master is responding…');let complete=false;const r=await api(request.nonce?'/api/roll':'/api/turn',request);if((r.headers.get('content-type')||'').includes('application/json')){const e=await r.json();if(e.type==='done'){state=e.state;render();$('action').value='';status('Action sent to human DM');return}if(e.type!=='check_required')throw Error('Unexpected action response');openRequestedDice({...request,check:e.check,nonce:e.nonce},e.reason);status('DM requests '+e.check);return}const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='';try{while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});let nl;while((nl=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,nl);buffer=buffer.slice(nl+1);if(!line.trim())continue;const e=JSON.parse(line);if(e.type==='roll'){await revealDie(e);$('live').textContent=e.check+': D20 '+e.value+' '+(e.bonus>=0?'+':'')+e.bonus+' = '+e.total+' (target '+e.dc+') — '+e.outcome+'\n\n';}if(e.type==='no_roll')$('live').textContent='No roll required.\n\n';if(e.type==='text')$('live').textContent+=e.text;if(e.type==='error')throw Error(e.error);if(e.type==='done'){state=e.state;complete=true;render();$('live').textContent='';$('action').value='';status('Turn saved')}}if(done)break}}finally{reader.releaseLock()}if(!complete)throw Error('Turn not confirmed. Refresh campaign before retrying.');}

$('remember').checked=true;$('profileName').value=storage.get('lr-profile-name')||'';
task(async()=>{try{await connect(true)}catch(e){status('Sign in to connect, or retry if the host is offline.')}});
$('invite').onclick=()=>task(async()=>{const url=new URL(location.origin+'/');url.searchParams.set('campaign',state.id);try{await navigator.clipboard.writeText(url.href);status('Invitation copied. Send privately to a friend already on your Tailscale network.')}catch{prompt('Copy this private campaign link',url.href)}});
$('chatSend').onclick=()=>task(async()=>{if(!state.mine.length)throw Error('Claim a character first');const text=$('chattext').value.trim();if(!text)return;state=await json('/api/chat',{id:state.id,player:Number($('actor').value),text});$('chattext').value='';render()});
let pollRunning=false;
setInterval(async()=>{
 if(pollRunning||!state||($('game').hidden&&$('lobby').hidden))return;
 const cid=state.id;pollRunning=true;
 try{
 if(state.phase==='lobby'){if(busy)return;const next=await json('/api/campaign/'+cid);if(state?.id===cid&&!busy&&next.revision!==state.revision){state=next;render()}return}
 const snapshot=await json('/api/live/'+cid);
 if(state?.id!==cid||$('game').hidden)return;
 if(!busy&&snapshot.revision!==state.revision){
 const next=await json('/api/campaign/'+cid);
 if(state?.id!==cid||busy||$('game').hidden)return;
 state=next;render();return;
 }else if(!busy){state.active_player=snapshot.active_player;state.round=snapshot.round}
 state.art_activity=snapshot.art_activity||state.art_activity;renderArtActivity();
 renderTurn(snapshot.live||{});
 }catch(e){if(state?.id===cid&&!busy){if(e.message==='Campaign not found'){state=null;resetDice();menu();await listCampaigns();status('Campaign archived or no longer available.')}else status(e.message)}}
 finally{pollRunning=false}
},450);

const editFields={name:'charName',species:'charSpecies',role:'charRole',ability:'charAbility',background:'charBackground',appearance:'charAppearance',ability_attribute:'charAbilityAttr'};
for(const id of Object.values(editFields))$(id).addEventListener('input',()=>{dirty=true});
function renderLobby(){document.body.classList.remove('in-adventure');
 $('setup').hidden=true;$('game').hidden=true;$('lobby').hidden=false;
 $('lobbyTitle').textContent=state.title;
 $('lobbySummary').textContent=(state.ready.length+(state.ai_players||[]).length)+'/'+(state.players.length-(state.inactive_players||[]).length)+' ready · '+settingsSummary(state.settings);
 $('resume').value=state.id;if($('remember').checked)storage.set(LAST,state.id);
 const slots=$('slots');slots.replaceChildren();
 state.players.forEach((p,i)=>{
 const row=document.createElement('fieldset');const label=document.createElement('legend');
 label.textContent='Slot '+(i+1)+' · '+((state.inactive_players||[]).includes(i)?'Inactive':(state.ai_players||[]).includes(i)?'AI':state.mine.includes(i)?'You':state.claimed.includes(i)?'Joined':'Open');
 row.append(label);const info=document.createElement('p');info.textContent=p.name+' · '+[p.species,p.role,p.ability].filter(Boolean).join(' / ')+' · '+(state.ready.includes(i)?'Ready':'Not ready');row.append(info);
 if(!state.claimed.includes(i)&&!(state.inactive_players||[]).includes(i)&&!state.mine.length){const b=document.createElement('button');b.textContent='Join this slot';b.onclick=()=>task(async()=>{state=await json('/api/lobby/slot',{id:state.id,player:i});editorKey='';dirty=false;render()});row.append(b)}
 if(state.is_host)partyRowControls(row,i);slots.append(row);
 });
 $('lobbyPartyAdd').hidden=!state.is_host;
 const index=state.mine[0];$('editor').hidden=index===undefined;
 if(index!==undefined){const key=state.id+':'+index;if(key!==editorKey||!dirty){for(const [k,id] of Object.entries(editFields))$(id).value=state.players[index][k]||'';loadSheet(state.players[index]);editorKey=key;dirty=false}}
 renderSettings();
 $('startAdventure').hidden=!state.is_host;
 $('startAdventure').textContent=state.ready.length+(state.ai_players||[]).length===state.players.length-(state.inactive_players||[]).length?'Start adventure':'Start adventure (waiting for ready players)';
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

const settingFields={dm_control:['dmControl','lobbyDMControl'],tone:['mode','lobbyTone'],chaos:['chaos','lobbyChaos'],difficulty:['difficulty','lobbyDifficulty'],freedom:['freedom','lobbyFreedom'],length:['length','lobbyLength'],custom:['custom','lobbyCustom']};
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
function checkBonus(p,c){if(c==='Mastery ability'||c==='Secondary ability'){const spec=c==='Mastery ability'?state.specializations[p.specialization]:state.paths[p.secondary_path];return spec?mod(p.attributes[spec.attribute])+2:0}if(c==='Combat attack'&&p.talents.includes('Precision'))return mod(p.attributes.strength)+(state.catalog[p.equipment.weapon]?.bonus||0)+1;if(c==='Signature ability'&&p.specialization==='Skald')return mod(p.attributes[p.ability_attribute])+3+Math.floor((p.level-1)/4);if(['Taunt','Expose weakness','Sweep attack','Prepare'].includes(c))return mod(p.attributes[{'Taunt':'charisma','Expose weakness':'wisdom','Sweep attack':'strength','Prepare':'dexterity'}[c]]);if(c==='Path ability'||c==='Custom spell')return mod(p.attributes[state.paths[p.path].attribute])+2;if(c==='Defend'||c==='Flee')return mod(p.attributes.dexterity);if(c==='Combat attack'||c==='Item power')return mod(p.attributes.strength)+(state.catalog[p.equipment.weapon]?.bonus||0);if(c==='Signature ability')return mod(p.attributes[p.ability_attribute])+2+Math.floor((p.level-1)/4);if(c in skillMap)return mod(p.attributes[skillMap[c]])+(p.skills.includes(c)?2+Math.floor((p.level-1)/4):0);return attributes.includes(c)?mod(p.attributes[c]):0}
function renderChecks(){
 const p=state.players[Number($('actor').value)],previous=$('check').value;
 const options=['Auto','Unmodified',...(state.combat?['Combat attack','Defend','Flee','Taunt','Expose weakness','Prepare',...(p?.energy>=2?['Sweep attack']:[]),...(p?.specialization&&p.energy>=4?['Mastery ability']:[]),...(p?.secondary_path&&p.energy>=3?['Secondary ability']:[]),...(p?.path&&p.energy>=3?['Path ability',...(p.custom_spell?['Custom spell']:[])]:[]),...(state.catalog[p?.equipment?.weapon]?.power?['Item power']:[])]:[]),...attributes,...Object.keys(skillMap),...(p?.ability&&p.energy>=2?['Signature ability']:[]),...(!state.combat&&p&&p.energy<p.max_energy?['Rest']:[])];
 if(state.training_mode&&state.is_host){options.push('Training: No roll');if(!state.combat)options.push('Training: Unmodified',...attributes.map(x=>'Training: '+x),...Object.keys(skillMap).map(x=>'Training: '+x))}
 $('check').replaceChildren(...options.map(c=>new Option(c+(p?' ('+signed(checkBonus(p,c))+')':''),c)));
 if(options.includes(previous))$('check').value=previous;
 const target=$('combatTarget'),old=target.value;const enemies=state.combat?.enemies||[];target.replaceChildren(...enemies.filter(e=>e.hp>0).map(e=>new Option(e.name+' · '+e.hp+'/'+e.max_hp+' HP',e.id)));if(Array.from(target.options).some(e=>e.value===old))target.value=old;$('targetLabel').hidden=!enemies.length;const ally=$('allyTarget'),oldAlly=ally.value;ally.replaceChildren(...state.claimed.map(i=>new Option(state.players[i].name,i)));ally.value=Array.from(ally.options).some(o=>o.value===oldAlly)?oldAlly:String($('actor').value);$('allyLabel').hidden=!state.combat||!(['Healer','Bard'].includes(p?.path)||['Healer','Bard'].includes(p?.secondary_path)||p?.custom_effect==='heal');
 previewCheck();
}
function previewCheck(){const p=state?.players[Number($('actor').value)],c=$('check').value;$('checkPreview').textContent=!p||!state.mine.length?'Claim a character first':c==='Signature ability'?'Uses '+p.ability+'; costs 2 energy':c==='Mastery ability'?state.specializations[p.specialization].ability+' · 4 energy':c==='Secondary ability'?state.paths[p.secondary_path].ability+' · 3 energy':c==='Taunt'?'Draw single-target enemy attacks and defend this round':c==='Expose weakness'?'Next hit on chosen enemy this round gains 3 damage':c==='Prepare'?'Next offensive roll gains +3':c==='Sweep attack'?'Costs 2 energy; hits all living enemies on success':c==='Rest'?'Successful breather restores 3 energy':c==='Auto'?'Ordinary questions need no roll; uncertain actions may require one':'Suggested check modifier: '+signed(checkBonus(p,c))}
$('actor').onchange=()=>{renderChecks();renderMechanics();renderVisuals();renderCivilization();renderDungeon();renderTurn(currentLive)};$('check').onchange=previewCheck;

const choose=a=>a[Math.floor(Math.random()*a.length)];
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const origins=['an orbital scrapyard','a forgotten mountain monastery','a wandering carnival','a city beneath the sea','an interdimensional library','a desert trade caravan','a haunted space station','a village of inventors','a fallen kingdom','a traveling guild'];
const motives=['seeking a lost companion','trying to repay an old debt','searching for an impossible treasure','trying to clear their name','seeking the truth about a vanished mentor','protecting a mysterious heirloom','trying to restore their reputation','hunting a rogue invention'];
const speciesPool=['Human','Elf','Dwarf','Minotaur','Goblin','Tiefling','Android','Undead','Dragonkin','Alien shapeshifter','Living construct','Feline humanoid','Orc','Fae'];
const roles=[
 ['Rune Knight','Runic Strike','strength'],['Shadow Courier','Shadow Step','dexterity'],['Arcane Engineer','Reality Hack','intelligence'],['Starship Medic','Emergency Remedy','wisdom'],['Cursed Guardian','Iron Resolve','constitution'],['Diplomatic Bard','Silver Tongue','charisma'],['Culinary Paladin','Divine Bonk','strength'],['Storm Sorcerer','Thunder Spark','charisma'],['Relic Hunter','Relic Sense','wisdom'],['Cybernetic Ranger','Precision Shot','dexterity'],['Chronomancer','Time Glimpse','intelligence'],['Wasteland Survivor','Last Stand','constitution']];
$('randomCharacter').onclick=()=>{
 if(busy||!state||state.phase!=='lobby'||!state.mine.length)return;
 const role=choose(roles),species=choose(speciesPool);
 const fields={name:choose(['Astra','Bram','Nyx','Kora','Vex','Orin','Zara','Rune','Thorne','Pip','Milo','Echo','Sable','Juno','Rook'])+' '+choose(['Ironwind','Starfall','Moonforge','Dustwalker','Blackthorn','Brightblade','Voidwalker','Copperleaf','Stormborn','Nightwhistle','Gearheart','Ashwood']),species,role:role[0],ability:role[1],ability_attribute:role[2],background:'From '+choose(origins)+', '+choose(motives)+'.',appearance:choose(['Weathered armor','A long travel coat','An ornate cloak','Practical leather gear','A patchwork uniform','Ceremonial robes'])+' with '+choose(['silver trim','glowing runes','a crimson scarf','a battered satchel','a mysterious pendant','bright blue accents','a polished metal insignia'])+'.'};
 for(const [k,id] of Object.entries(editFields))$(id).value=fields[k];
 const stats=shuffle([15,14,13,12,10,8]);loadSheet({attributes:Object.fromEntries(attributes.map((k,i)=>[k,stats[i]])),skills:shuffle(Object.keys(skillMap)).slice(0,2)});
 dirty=true;status('Random character generated. Edit anything, then Save and ready.');
};
function resetDice(){clearInterval(diceTicker);diceTicker=null;pendingRoll=null;$('dieArt').classList.remove('rolling');$('rollDice').disabled=false;$('cancelDice').disabled=false;$('rollLabel').textContent='Tap to roll';$('dieFace').textContent='?';$('diceResult').textContent='';if($('diceDialog').open)$('diceDialog').close()}
function openRequestedDice(request,reason){
 if(!state||request.turn!==state.turn||!state.mine.includes(request.player))return;
 pendingRoll=request;
 const p=state.players[request.player],check=request.check;
 $('diceAction').textContent=p.name+' · '+check+'\n'+request.action+'\n'+(reason||'DM requested this check.');
 $('diceResult').textContent='Modifier '+signed(checkBonus(p,check))+' · target '+({Story:5,Easy:8,Normal:12,Hard:15,Brutal:18}[state.settings.difficulty]);
 $('dieFace').textContent='?';$('rollLabel').textContent='Tap to roll';
 $('cancelDice').textContent='Close (roll later)';
 if(!$('diceDialog').open)$('diceDialog').showModal();
}
$('send').onclick=()=>{
 if(busy||!state||state.phase!=='active'||!canAct())return;
 if(currentLive.phase==='awaiting_roll'){
  openRequestedDice({id:state.id,turn:state.turn,player:state.active_player,action:currentLive.action,check:currentLive.check,nonce:currentLive.nonce},currentLive.reason);return;
 }
 const action=$('action').value.trim()||({Defend:'I take a defensive stance.',Flee:'I attempt to retreat.','Combat attack':'I attack the selected enemy.','Item power':'I activate my magical weapon against the selected enemy.','Path ability':'I use my path ability.','Custom spell':'I cast my custom spell.'}[$('check').value]||'');if(!action){status('Enter an action first');return}
 const player=state.active_player;
 if($('actor').value!==String(player)){$('actor').value=String(player);renderChecks()}
 task(()=>submitRoll({id:state.id,turn:state.turn,player,action,check:$('check').value,target:$('combatTarget').value,ally:Number($('allyTarget').value)}));
};
$('cancelDice').onclick=()=>{if(!busy){resetDice();renderTurn(currentLive)}};
$('diceDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy){resetDice();renderTurn(currentLive)}});
let rollStarted=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function revealDie(e){
 await pause(Math.max(0,1000-(performance.now()-rollStarted)));
 clearInterval(diceTicker);diceTicker=null;$('dieArt').classList.remove('rolling');$('dieFace').textContent=String(e.value);$('rollLabel').textContent='D20: '+e.value;
 $('diceResult').textContent=e.value+' '+signed(e.bonus)+' = '+e.total+' / target '+e.dc+' — '+e.outcome;
 await pause(1250);if($('diceDialog').open)$('diceDialog').close();
}
$('rollDice').onclick=()=>{
 if(busy||!pendingRoll||!canAct())return;
 const request=pendingRoll;
 $('rollDice').disabled=true;$('cancelDice').disabled=true;$('dieArt').classList.add('rolling');$('rollLabel').textContent='Rolling…';$('diceResult').textContent='Waiting for server roll';rollStarted=performance.now();diceTicker=setInterval(()=>{$('dieFace').textContent=String(1+Math.floor(Math.random()*20))},95);
 task(async()=>{try{await submitRoll(request)}finally{resetDice()}});
};

function mechanic(op,extra={}){if(pendingRoll||currentLive.phase==='awaiting_roll'){status('Finish or pass the requested dice roll first.');return}return task(async()=>{if(!state.mine.length)throw Error('Claim your character first');state=await json('/api/mechanics',{id:state.id,revision:state.revision,player:Number($('actor').value),op,...extra});render();status('Action saved')})}
function addAction(parent,label,op,extra,disabled=false){const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=()=>mechanic(op,extra);parent.append(b)}
function baseItemDescription(spec){if(!spec)return 'Story item';return spec.kind==='weapon'?'Damage '+spec.damage+' · attack bonus +'+spec.bonus:spec.kind==='armor'?'Damage reduction '+spec.guard:spec.kind==='consumable'?(spec.heal?'Restore '+spec.heal+' HP':'Restore '+spec.energy+' energy'):'Utility item'}
function describeItem(spec){return baseItemDescription(spec)+(spec?.material?' · Crafting material':'')+(spec?.upgrade?' · Upgrade +'+spec.upgrade:'')+(spec?.socket?' · '+(spec.gem||'Empty socket'):'')+(spec?.element_damage?' · '+spec.element+' +'+spec.element_damage+' damage':'')+(spec?.power?' · '+spec.power+' (+'+spec.power_damage+' damage, '+spec.power_cost+' energy)':'')+(spec?.level_required>1?' · Level '+spec.level_required+' required':'')}
function renderExchange(p,c){
 const box=$('tradePanel');box.replaceChildren();if(!p)return;
 const index=Number($('actor').value),targets=state.claimed.filter(i=>i!==index);
 const recipient=node('select');recipient.append(...targets.map(i=>new Option(state.players[i].name,i)));
 const items=node('select');items.append(...Object.entries(p.items).filter(([k,n])=>n>0).map(([k,n])=>new Option(k+' ×'+n,k)));
 const qty=node('input');qty.type='number';qty.min='1';qty.value='1';qty.setAttribute('aria-label','Quantity');
 const price=node('input');price.type='number';price.min='0';price.value='10';price.setAttribute('aria-label','Trade price in gold');
 const field=(label,el)=>{const l=node('label','',label);l.append(el);box.append(l)};
 field('Recipient',recipient);field('Item',items);field('Quantity / gold amount',qty);field('Offer price (GP)',price);
 const action=(label,op,extra,disabled=false)=>{const b=node('button','',label);b.disabled=!!c||disabled;b.onclick=()=>{if(confirm(label+'?'))mechanic(op,extra())};box.append(b)};
 const values=()=>({item:items.value,target:Number(recipient.value),quantity:Number(qty.value),price:Number(price.value)});
 action('Give item','gift',values,!targets.length||!items.options.length);
 action('Give gold','gift_gold',values,!targets.length);
 action('Offer item for gold','offer',values,!targets.length||!items.options.length);
 action('Drop item here','drop',values,!items.options.length);
 box.append(node('h3','','Trade offers'));
 for(const o of state.trade_offers||[]){
  if(o.seller!==index&&o.buyer!==index)continue;
  box.append(node('p','',state.players[o.seller].name+' → '+state.players[o.buyer].name+': '+o.quantity+' × '+o.item+' for '+o.price+' GP'));
  if(o.buyer===index){action('Accept offer','accept_trade',()=>({offer:o.id}));action('Decline offer','decline_trade',()=>({offer:o.id}))}
  if(o.seller===index)action('Cancel offer','cancel_trade',()=>({offer:o.id}));
 }
 box.append(node('h3','','Items on the ground'));
 for(const [item,n] of Object.entries(state.dropped_items?.[state.world.location||'Unmapped location']||{})){
  box.append(node('p','',item+' ×'+n));action('Pick up one '+item,'pickup',()=>({item,quantity:1}));
 }
}

const rarityColors={Common:'#aeb5b2',Uncommon:'#76be94',Rare:'#87b9ed',Epic:'#b997e6',Legendary:'#f3c665'};
function itemArtwork(name,spec={}){
 const color=rarityColors[spec.rarity]||rarityColors.Common;
 const kind=spec.kind||'misc',lower=name.toLowerCase();
 const staff=/staff|wand|scepter/.test(lower),hammer=/hammer|mace/.test(lower),dagger=/dagger/.test(lower),shield=/shield/.test(lower);
 let shape='';
 if(kind==='weapon'&&staff)shape='<path d="M43 112L80 40" stroke="#59412b" stroke-width="10" stroke-linecap="round"/><path d="M43 112L80 40" stroke="#c59a62" stroke-width="3"/><path d="M72 45L62 25 76 9 97 21 93 42 80 49Z" fill="url(#gem)" stroke="#d9c0a0" stroke-width="2"/><path d="M74 15L81 31 96 23M81 31L75 44" fill="none" stroke="#f1ead5" opacity=".7"/>';
 else if(kind==='weapon'&&hammer)shape='<path d="M47 115L80 49" stroke="#785237" stroke-width="11"/><path d="M47 115L80 49" stroke="#c7a16c" stroke-width="3"/><path d="M59 25L96 42 108 27 111 14 76 0 63 7Z" transform="translate(0 12)" fill="url(#metal)" stroke="#d9c8a5" stroke-width="2"/>';
 else if(kind==='weapon')shape='<g transform="rotate(34 64 64)"><path d="M59 88L52 '+(dagger?'48':'20')+' 64 '+(dagger?'29':'4')+' 76 '+(dagger?'48':'20')+' 69 88Z" fill="url(#metal)" stroke="#d7d8d4" stroke-width="1.5"/><path d="M64 12V85" stroke="#f1eee2" opacity=".8"/><path d="M44 87Q64 95 84 87L82 97H46Z" fill="url(#gold)" stroke="#594328"/><path d="M59 97H69V116H59Z" fill="#684132" stroke="#b38b58"/><path d="M55 116H73L70 123H58Z" fill="url(#gold)"/></g>';
 else if(kind==='armor'&&shield)shape='<path d="M28 21L64 10 100 21V62Q98 95 64 117 30 95 28 62Z" fill="url(#metal)" stroke="#c9a86c" stroke-width="4"/><path d="M38 29L64 21 90 29V61Q87 86 64 104 41 86 38 61Z" fill="#263746" stroke="#a48b61"/><path d="M64 34L80 59 64 84 48 59Z" fill="url(#gold)"/>';
 else if(kind==='armor')shape='<path d="M43 18L25 26 10 50 31 65 39 51 40 110Q64 120 88 110L89 51 97 65 118 50 103 26 85 18 64 35Z" fill="url(#metal)" stroke="#c5ad86" stroke-width="2"/><path d="M43 18L64 35 85 18M41 56Q64 76 87 56M40 84H88M44 96H84" fill="none" stroke="#273643" stroke-width="4"/><path d="M64 39L76 57 64 72 52 57Z" fill="url(#gold)"/>';
 else if(kind==='consumable')shape='<path d="M52 15H76V37Q96 48 100 76 104 108 64 115 24 108 28 76 32 48 52 37Z" fill="#b6d7d8" fill-opacity=".18" stroke="#c1d6d9" stroke-width="2"/><path d="M33 71Q61 63 95 71L96 83Q95 106 64 110 33 106 32 83Z" fill="url(#gem)" stroke="#d7cda5" stroke-opacity=".4"/><path d="M48 14H80V23H48Z" fill="url(#gold)"/><path d="M54 4H74V14H54Z" fill="#a87e53"/><path d="M43 55Q34 68 38 85" fill="none" stroke="#f7ffff" stroke-opacity=".65" stroke-width="3" stroke-linecap="round"/>';
 else shape='<path d="M34 39Q28 19 48 14H80Q100 19 94 39L106 103Q64 124 22 103Z" fill="#74573e" stroke="#c39d67" stroke-width="2"/><path d="M34 39Q64 55 94 39M36 46L33 104M92 46L95 104" fill="none" stroke="#b28c5f" stroke-width="3"/><path d="M55 51H73V69H55Z" fill="url(#gold)" stroke="#e2c791"/>';
 const liquid=kind==='consumable'&&/heal|health|life/.test(lower)?'#be4b63':kind==='consumable'&&/energy|mana|tonic/.test(lower)?'#4d9bd6':color;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="metal" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#edf0e9"/><stop offset=".45" stop-color="#8094a3"/><stop offset=".55" stop-color="#354959"/><stop offset="1" stop-color="#a5b2b9"/></linearGradient><linearGradient id="gold"><stop stop-color="#f0d99d"/><stop offset=".5" stop-color="#af8148"/><stop offset="1" stop-color="#72502d"/></linearGradient><radialGradient id="gem"><stop stop-color="#f4f4dd"/><stop offset=".35" stop-color="'+liquid+'"/><stop offset="1" stop-color="#24303d"/></radialGradient><radialGradient id="glow"><stop stop-color="'+color+'" stop-opacity=".35"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></radialGradient></defs><circle cx="64" cy="64" r="60" fill="url(#glow)"/><circle cx="64" cy="64" r="49" fill="none" stroke="'+color+'" stroke-opacity=".15" stroke-dasharray="3 6"/>'+shape+'</svg>';
 const im=node('img');im.alt='';const fallback='data:image/svg+xml,'+encodeURIComponent(svg),key=state?.item_art?.[name];im.src=/^[a-f0-9]{64}$/.test(key||'')?'/api/art/'+key:fallback;im.onerror=()=>{im.onerror=null;im.src=fallback};return im
}
function renderBackpack(p){
 const inv=$('inventoryItems'),rack=$('equipmentRack');inv.replaceChildren();rack.replaceChildren();
 const empty=$('inventoryEmpty');empty.hidden=true;
 if(!p){empty.textContent='Claim a character to view equipment.';empty.hidden=false;return}
 for(const kind of ['weapon','armor']){
  const name=p.equipment[kind],slot=node('button','equip-slot');slot.type='button';slot.append(node('small','',kind));
  if(name){slot.append(itemArtwork(name,state.catalog[name]),node('strong','',name));slot.onclick=()=>inspectItem(name)}
  else{slot.append(node('strong','','Empty slot'));slot.disabled=true}
  rack.append(slot)
 }
 let rows=Object.entries(p.items).filter(([n,q])=>q>0&&($('inventoryFilter').value==='all'||(state.catalog[n]?.kind||'misc')===$('inventoryFilter').value));
 const ranks=Object.keys(rarityColors);
 rows.sort((a,b)=>{const x=state.catalog[a[0]]||{},y=state.catalog[b[0]]||{};return ($('inventorySort').value==='name'?0:$('inventorySort').value==='value'?(y.price||0)-(x.price||0):ranks.indexOf(y.rarity||'Common')-ranks.indexOf(x.rarity||'Common'))||a[0].localeCompare(b[0])});
 if(!rows.length){empty.textContent='No items in this category.';empty.hidden=false}
 for(const [name,n] of rows){const spec=state.catalog[name]||{},rarity=spec.rarity||'Common',card=node('button','item-card');card.type='button';card.dataset.rarity=rarity;card.style.setProperty('--rarity',rarityColors[rarity]||rarityColors.Common);card.append(itemArtwork(name,spec),node('span','item-count','×'+n),node('strong','',name),node('small','',rarity+(Object.values(p.equipment).includes(name)?' · Equipped':'')));card.onclick=()=>inspectItem(name);inv.append(card)}
}
function inspectItem(name){
 const p=state?.players[Number($('actor').value)];if(!p||!(p.items[name]>0))return;
 const spec=state.catalog[name]||{},rarity=spec.rarity||'Common',c=state.combat;
 $('inspectArt').src=itemArtwork(name,spec).src;$('inspectName').textContent=name;$('inspectRarity').textContent=rarity.toUpperCase()+' · '+(spec.kind||'misc').toUpperCase();$('inspectRarity').style.color=rarityColors[rarity]||rarityColors.Common;
 $('inspectDescription').textContent=spec.description||'An item carried in your inventory.';
 const stats=$('inspectStats');stats.replaceChildren(node('p','','Quantity: '+p.items[name]),node('p','',describeItem(spec)),node('p','','Value: '+(spec.price||0)+' GP'));
 const compare=$('inspectCompare');compare.hidden=true;
 if(['weapon','armor'].includes(spec.kind)){const old=p.equipment[spec.kind],prev=state.catalog[old]||{};if(old&&old!==name){const k=spec.kind==='weapon'?'damage':'guard';const delta=(spec[k]||0)-(prev[k]||0);compare.textContent='Compared with '+old+'\n'+(k==='damage'?'Base damage':'Damage reduction')+': '+(delta>=0?'+':'')+delta;if(k==='damage'){const bonus=(spec.bonus||0)-(prev.bonus||0);compare.textContent+='\nAttack bonus: '+(bonus>=0?'+':'')+bonus}compare.hidden=false}}
 const actions=$('inspectActions');actions.replaceChildren();
 const btn=(label,op,disabled)=>{const b=node('button','',label);b.disabled=disabled;b.onclick=()=>{$('itemInspect').close();mechanic(op,{item:op==='unequip'?spec.kind:name})};actions.append(b)};
 if(['weapon','armor'].includes(spec.kind)){if(p.equipment[spec.kind]===name)btn('Unequip','unequip',!!c);else btn('Equip','equip',!!c||p.level<(spec.level_required||1))}
 if(spec.kind==='consumable')btn('Use item','use',false);
 if(state.catalog[name])btn('Sell · '+Math.floor(spec.price/2)+' GP','sell',!!c||!state.local_merchant||(p.items[name]===1&&Object.values(p.equipment).includes(name)));
 if(state.art_enabled&&state.mine.length){const art=node('button','','Illustrate item');art.disabled=sceneArtBusy;art.onclick=()=>{$('itemInspect').close();illustrate('item',name)};actions.append(art)}
 if(!$('itemInspect').open)$('itemInspect').showModal()
}
$('closeInspect').onclick=()=>$('itemInspect').close();
for(const id of ['inventoryFilter','inventorySort'])$(id).onchange=()=>{if(state)renderBackpack(state.mine.length?state.players[Number($('actor').value)]:null)};

function renderWorkshop(p){
 const box=$('workshopPanel');box.replaceChildren();if(!p)return;
 const blocked=!!state.combat||p.hp<=0,skills=p.crafting||{},rank=k=>1+Math.min(4,Math.floor((skills[k]||0)/3));
 const pay=(m,g)=>p.gold>=g&&Object.entries(m).every(([k,n])=>(p.items[k]||0)>=n);
 const cost=(m,g)=>Object.entries(m).map(([k,n])=>k+' '+(p.items[k]||0)+'/'+n).join(' · ')+(g?' · '+g+' GP':'');
 const card=(title,description,op,extra,disabled)=>{const div=node('div','character-card');div.append(node('strong','',title),node('p','',description));const b=node('button','',''+({gather:'Gather',craft:'Craft',upgrade:'Upgrade',socket:'Create socket',enchant:'Socket gem'}[op]));b.disabled=blocked||disabled;b.onclick=()=>mechanic(op,extra);div.append(b);box.append(div)};
 box.append(node('h3','','Workshop skills'));for(const k of ['Smithing','Alchemy','Enchanting'])box.append(node('p','',k+' · Rank '+rank(k)+' · '+(skills[k]||0)+' completed actions'));
 box.append(node('h3','','Materials'));const mats=Object.keys(state.materials||{}).filter(k=>p.items[k]>0);box.append(node('p','',mats.map(k=>k+' ×'+p.items[k]).join(' · ')||'No materials yet.'));
 box.append(node('h3','','Gather resources'),node('small','','Each gathering activity is available once per character, location and in-game day. Explore or advance the story to replenish resources.'));
 const locationKey=Object.keys(state.world.locations||{}).find(k=>state.world.locations[k].name===state.world.location);
 for(const [name,materials] of Object.entries(state.gather_types||{})){const depleted=p.gathered?.[locationKey+'|'+name]===state.world.day;card(name,depleted?'Depleted until next in-game day':materials.join(' or ')+(state.local_civilization?.resources.includes(name)?' · 2–3 materials (regional bonus)':' · 1–2 materials'),'gather',{item:name},depleted||!locationKey)}
 box.append(node('h3','','Recipe book'));
 for(const [name,r] of Object.entries(state.recipes||{}))card(name,r.skill+' rank '+r.level+' · '+cost(r.materials,r.gold)+' · '+describeItem(state.catalog[name]),'craft',{item:name},rank(r.skill)<r.level||!pay(r.materials,r.gold));
 box.append(node('h3','','Equipment forge'),node('small','','Modify one owned copy. Upgrades cap at +3; weapons can have one elemental gem. Existing copies are not changed.'));
 const gear=Object.keys(p.items).filter(k=>p.items[k]>0&&['weapon','armor'].includes(state.catalog[k]?.kind));
 if(!gear.length){box.append(node('p','','No equipment to modify.'));return}
 const select=node('select');select.setAttribute('aria-label','Equipment to modify');select.append(...gear.map(k=>new Option(k,k)));box.append(select);
 const controls=node('div');box.append(controls);
 const renderGear=()=>{controls.replaceChildren();const item=select.value,s=state.catalog[item],u=s.upgrade||0;
 const add=(label,desc,op,extra,disabled)=>{const row=node('div','character-card');row.append(node('strong','',label),node('p','',desc));const b=node('button','',label);b.disabled=blocked||disabled;b.onclick=()=>{if(confirm(label+' on '+item+'?'))mechanic(op,{item,...extra})};row.append(b);controls.append(row)};
 const um={'Iron ore':2+u,'Arcane dust':1+u},ug=5*(u+1);add('Upgrade to +'+(u+1),u>=3?'Maximum upgrade reached':cost(um,ug)+' · +1 '+(s.kind==='weapon'?'damage':'guard')+' · Smithing rank '+(u+1),'upgrade',{},u>=3||rank('Smithing')<u+1||!pay(um,ug));
 if(s.kind==='weapon'){const sm={'Iron ore':2,'Arcane dust':2};add('Create weapon socket',s.socket?'Socket already present':cost(sm,8),'socket',{},s.socket||!pay(sm,8));if(s.socket&&!s.gem)for(const [gem,info] of Object.entries(state.materials||{}).filter(([k,v])=>v.element)){const em={[gem]:1,'Arcane dust':1};add('Insert '+gem,cost(em,5)+' · '+info.element+' damage (replaces existing element)','enchant',{gem},!pay(em,5))}}
 };select.onchange=renderGear;renderGear();
}
function renderMechanics(){
 const p=state.mine.length?state.players[Number($('actor').value)]:null,c=state.combat;
 $('combatStatus').textContent=c?'Round '+c.battle_round+' · '+c.enemies.filter(e=>e.hp>0).length+' enemies remaining · Party reward '+c.reward+' GP':'No active mechanical encounter';
 const chosen=$('encounterChoice').value;
 $('encounterChoice').replaceChildren(...state.encounters.map((e,i)=>new Option(e.name+' · '+e.hp+' HP',i)));
 if(chosen!=='')$('encounterChoice').value=chosen;
 $('equipmentStatus').textContent=p?'Weapon: '+(p.equipment.weapon||'None')+' · Armor: '+(p.equipment.armor||'None')+' · Gold: '+p.gold:'Claim a character first';
 $('merchantTitle').textContent=state.local_merchant?.name||'No local merchant';$('merchantHint').textContent=state.local_merchant?'Daily restocking · regional prices · available outside combat':'Explore or ask in the story for a merchant.';
 const inv=$('inventoryItems'),shop=$('shopItems');inv.replaceChildren();shop.replaceChildren();renderExchange(p,c);
 renderBackpack(p);renderWorkshop(p);
 if(!p)return;
 for(const [name,spec] of Object.entries(state.shop_catalog)){const row=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=name+' · '+spec.stock+' in stock';row.append(legend);const desc=document.createElement('p');desc.textContent=describeItem(spec);row.append(desc);addAction(row,'Buy · '+spec.price+' GP','buy',{item:name},!!c||p.gold<spec.price);shop.append(row)}
}
$('startEncounter').onclick=()=>mechanic('encounter',{encounter:Number($('encounterChoice').value)});
$('fleeEncounter').onclick=()=>{if(!state?.combat||!canAct())return;selectView('story');$('check').value='Flee';$('action').value='I attempt to retreat.';previewCheck();};
$('recoverCamp').onclick=()=>mechanic('recover');
$('unequipWeapon').onclick=()=>mechanic('unequip',{item:'weapon'});
$('unequipArmor').onclick=()=>mechanic('unequip',{item:'armor'});

const synth=window.speechSynthesis;
const speechAvailable=!!(synth&&window.SpeechSynthesisUtterance);
let speechRun=0,artRun=0,artCampaign='',speechVoices=[];
const voiceProfiles={neutral:[1,1],goblin:[1.35,1.12],deep:[.72,.9],soft:[1.08,.87],robotic:[.85,.93],bright:[1.23,1.05]};
function refreshVoices(){
 if(!speechAvailable)return;
 const select=$('voiceChoice'),wanted=select.value||storage.get('lr-voice')||'';
 speechVoices=synth.getVoices();
 select.replaceChildren(new Option('Device default',''),...speechVoices.map(v=>new Option(v.name+' ('+v.lang+')',v.voiceURI)));
 if(speechVoices.some(v=>v.voiceURI===wanted))select.value=wanted;
}
function stopSpeech(){speechRun++;if(speechAvailable)synth.cancel();$('speechStatus').textContent=''}
function speechSegments(text,profile='neutral'){
 const result=[];
 for(const line of text.split(/\n+/)){
 const match=line.match(/^\s*(.{1,70}?)\s*\[voice:\s*(goblin|deep|soft|robotic|bright|neutral)\s*\]\s*:\s*(.+)$/i);
 const content=match?match[3]:line.replace(/\[voice:\s*[^\]]+\]/gi,'');
 const style=match&&$('npcVoices').checked?match[2].toLowerCase():profile;
 for(const phrase of content.match(/[^.!?]+[.!?]*|[.!?]+/g)||[]){const part=phrase.trim();if(part)result.push({text:part,style})}
 }
 return result;
}
function readSpeech(text,profile='neutral'){
 if(!speechAvailable){$('speechStatus').textContent='Speech playback is unavailable in this browser. Try your device read-aloud accessibility feature.';return}
 stopSpeech();const run=speechRun,segments=speechSegments(text,profile);
 if(!segments.length){$('speechStatus').textContent='No text to read';return}
 const voice=speechVoices.find(v=>v.voiceURI===$('voiceChoice').value);
 const rate=Number($('voiceRate').value)||1;
 $('speechStatus').textContent='Reading aloud…';
 let i=0;
 function next(){
 if(run!==speechRun)return;
 if(i>=segments.length){$('speechStatus').textContent='Finished reading';return}
 const part=segments[i++],u=new SpeechSynthesisUtterance(part.text),[pitch,speed]=voiceProfiles[part.style]||voiceProfiles.neutral;
 if(voice)u.voice=voice;else u.lang='en-US';u.pitch=pitch;u.rate=Math.max(.5,Math.min(1.8,rate*speed));
 u.onend=next;u.onerror=e=>{if(run===speechRun)$('speechStatus').textContent='Voice playback stopped: '+e.error};
 synth.speak(u);
 }
 next();
}
function renderNarration(){
 const panel=$('readHistory');panel.replaceChildren();
 for(const entry of state.log.filter(e=>e.speaker==='Dungeon Master').slice(-5).reverse()){
 const b=document.createElement('button');b.textContent='🔊 '+entry.text.replace(/\[voice:[^\]]+\]/gi,'').slice(0,85)+'…';b.onclick=()=>readSpeech(entry.text);panel.append(b);
 }
}
$('readLatest').onclick=()=>{const e=[...state.log].reverse().find(x=>x.speaker==='Dungeon Master');if(e)readSpeech(e.text)};
$('stopReading').onclick=stopSpeech;
$('voiceChoice').onchange=()=>storage.set('lr-voice',$('voiceChoice').value);
if(speechAvailable){refreshVoices();synth.addEventListener('voiceschanged',refreshVoices)}else{$('speechStatus').textContent='Browser speech synthesis unavailable'}
let artDiagnosticBusy=false;
$('checkArtEngine').onclick=async()=>{
 if(artDiagnosticBusy)return;artDiagnosticBusy=true;$('checkArtEngine').disabled=true;$('artEngineStatus').textContent='Checking the host artwork API…';
 try{const d=await json('/api/art/status');$('artEngineStatus').textContent=!d.enabled?'Disabled on host. Start with Start-Loreless-Art.bat after setting up the image engine.':!d.reachable?(d.diagnostic||'Engine not reachable'):'Connected · '+d.quality+' quality · '+(d.checkpoint||'Checkpoint not reported')+' · '+d.phase+(d.error?' · Last error: '+d.error:'')}
 catch(e){$('artEngineStatus').textContent=e.message}
 finally{artDiagnosticBusy=false;$('checkArtEngine').disabled=false}
};
function artInProgress(){return !!(state?.art_activity?.phase&&state.art_activity.phase!=='idle')}
function renderArtActivity(){
 if(!state)return;
 const a=state.art_activity||{},working=artInProgress(),msg=working?'Artwork engine: '+a.phase+(a.automatic?' · automatic illustration':''):'Artwork engine idle';
 $('autoArtActivity').textContent=msg;$('artTurnBanner').hidden=!working;$('artTurnBanner').textContent=working?'The artist is working — DM actions temporarily paused.':'';
 $('saveAutoArtMode').disabled=!state.is_host||working;
}
function renderAutoArt(){
 const cfg=state.auto_art||{mode:'Manual'};
 $('autoArtMode').value=cfg.mode;$('autoArtMode').disabled=!state.is_host;
 $('autoArtSummary').textContent=(state.is_host?'Host setting. ':'Only the campaign host can change this. ')+({Manual:'Generate images on demand.',Immersive:'Illustrate missing portraits, discoveries, important NPCs, rare high-tier loot and bosses.',Cinematic:'Immersive plus additional battles and periodic story scenes.'}[cfg.mode]||'')+' One automatic image per turn, with a cooldown.';
 const q=$('autoArtQueue');q.replaceChildren();
 if(cfg.error)q.append(node('p','','Last automatic generation error: '+cfg.error+' (retry cooldown: five minutes)'));
 if(!state.art_enabled)q.append(node('p','','Local artwork engine disabled on host.'));
 else if(cfg.mode!=='Manual'){const jobs=state.auto_art_pending||[];q.append(node('strong','','Eligible artwork · '+jobs.length+(jobs.length===12?'+':'')));for(const job of jobs)q.append(node('p','combat-event',job.kind.replace('_',' ')+' · '+job.label));if(!jobs.length)q.append(node('small','','No missing illustrations currently eligible.'))}
 renderArtActivity();
}
$('saveAutoArtMode').onclick=()=>task(async()=>{const cid=state.id;const next=await json('/api/art/mode',{id:cid,mode:$('autoArtMode').value});if(state?.id===cid){state=next;render();status('Artwork mode saved')}});
function renderArt(){
 renderAutoArt();
 if(artCampaign!==state.id){artCampaign=state.id;artRun++;$('artImage').hidden=true;$('artImage').removeAttribute('src')}
 $('artStatus').textContent=state.art_enabled?'Local art enabled · '+state.art_quality+' quality. Check engine connection before generating.':'Optional art engine not configured. Gameplay and voice still work.';
 const kind=$('artKind').value,select=$('artSubject'),previous=select.value;
 $('npcLabel').hidden=kind!=='npc';select.parentElement.hidden=kind==='scene'||kind==='npc';
 const choices=kind==='character'?state.players.flatMap((p,i)=>state.mine.includes(i)?[new Option(p.name,String(i))]:[]):kind==='item'?[...new Set(state.players.flatMap(p=>Object.keys(p.items).filter(k=>p.items[k]>0)))].map(k=>new Option(k,k)):[];
 select.replaceChildren(...choices);if(choices.some(x=>x.value===previous))select.value=previous;
 $('generateArt').disabled=!state.art_enabled||studioArtBusy;$('advancedArt').disabled=!state.art_enabled||studioArtBusy;
}
$('artKind').onchange=renderArt;
let studioArtBusy=false;
let advancedArtTarget=null;
function studioSubject(){const kind=$('artKind').value,key=kind==='npc'?$('npcDescription').value:$('artSubject').value;return {id:state.id,kind,key}}
function openAdvancedArt(target){if(!state?.art_enabled||studioArtBusy)return;advancedArtTarget={...target,id:state.id};$('advancedArtSubject').textContent=target.label||target.kind;$('advancedDescription').value='';$('advancedFraming').value='auto';$('advancedStyle').value='auto';$('advancedArtDialog').showModal()}
$('advancedArt').onclick=()=>{if(!state)return;const target=studioSubject();openAdvancedArt({...target,label:target.kind==='character'?state.players[Number(target.key)]?.name:target.kind==='scene'?'Latest scene':target.key})};
$('cancelAdvancedArt').onclick=()=>$('advancedArtDialog').close();
$('generateAdvancedArt').onclick=()=>{const t=advancedArtTarget;if(!t||state?.id!==t.id){$('advancedArtDialog').close();return}const advanced={description:$('advancedDescription').value.trim(),framing:$('advancedFraming').value,style:$('advancedStyle').value};$('advancedArtDialog').close();selectView('social');runStudioArt(t,advanced)};
$('generateArt').onclick=()=>{if(state)runStudioArt(studioSubject())};
async function runStudioArt(target,advanced=null){
 if(!state||!state.art_enabled||studioArtBusy||state.id!==target.id)return;
 const {id,kind,key}=target,run=++artRun;studioArtBusy=true;
 $('generateArt').disabled=true;$('advancedArt').disabled=true;$('artStatus').textContent='Generating local artwork…';
 try{const result=await json('/api/art',{id,kind,key,regenerate:!!advanced||$('regenerateArt').checked,advanced});if(run!==artRun||state?.id!==id)return;$('artImage').src=result.url;$('artImage').hidden=false;$('artStatus').textContent='Artwork ready (saved on host)';if(state?.id===id){const fresh=await json('/api/campaign/'+id);if(state?.id===id){state=fresh;render()}}}
 catch(e){if(run===artRun)$('artStatus').textContent=e.message}
 finally{studioArtBusy=false;$('generateArt').disabled=!state?.art_enabled;$('advancedArt').disabled=!state?.art_enabled}
};

function journalRows(id,rows,format){
 const box=$(id);box.replaceChildren();
 if(!rows.length){const p=document.createElement('p');p.textContent='Nothing recorded yet.';box.append(p);return}
 for(const row of rows){const p=document.createElement('p');p.textContent=format(row);box.append(p)}
}
let atlasSelected='',atlasCampaign='',atlasZoom=1;
function renderWorldMap(w){
 const hour=w.hour??8,day=w.day??1;
 $('worldClock').textContent='Day '+day+' · '+String(hour).padStart(2,'0')+':00 · '+(hour>=6&&hour<18?'Daylight':'Night');
 const map=$('worldMap'),locations=Object.entries(w.locations||{}),current=locations.find(([k,l])=>l.name===w.location)?.[0],coords=w.atlas||{};
 if(atlasCampaign!==state.id){atlasCampaign=state.id;atlasSelected=current||locations[0]?.[0]||'';atlasZoom=1}
 if(!w.locations[atlasSelected])atlasSelected=current||locations[0]?.[0]||'';
 const sx=map.scrollLeft,sy=map.scrollTop;map.replaceChildren();
 $('atlasCount').textContent=locations.filter(([k,l])=>l.visited).length+' visited · '+locations.length+' charted';
 if(!locations.length){map.append(node('p','','Explore the story to discover locations.'));$('atlasDetail').replaceChildren();return}
 const placed=locations.filter(([k])=>Array.isArray(coords[k]));
 if(!placed.length){map.append(node('p','','Map coordinates will appear after campaign refresh.'));return}
 const xs=placed.map(([k])=>coords[k][0]),ys=placed.map(([k])=>coords[k][1]),minX=Math.min(...xs)-1,minY=Math.min(...ys)-1;
 const width=Math.max(420,(Math.max(...xs)-minX+2)*146),height=Math.max(320,(Math.max(...ys)-minY+2)*108);
 const canvas=node('div','atlas-canvas');canvas.style.width=width*atlasZoom+'px';canvas.style.height=height*atlasZoom+'px';
 const xy=k=>[(coords[k][0]-minX)*146*atlasZoom,(coords[k][1]-minY)*108*atlasZoom];
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('width','100%');svg.setAttribute('height','100%');svg.setAttribute('aria-hidden','true');svg.classList.add('atlas-routes');
 for(const edge of w.routes||[]){if(!coords[edge[0]]||!coords[edge[1]])continue;const [x1,y1]=xy(edge[0]),[x2,y2]=xy(edge[1]),line=document.createElementNS(ns,'path');line.setAttribute('d','M'+x1+' '+y1+' Q'+((x1+x2)/2+15)+' '+((y1+y2)/2-12)+' '+x2+' '+y2);line.setAttribute('fill','none');line.setAttribute('stroke','#836b43');line.setAttribute('stroke-width','2');line.setAttribute('stroke-dasharray','5 5');svg.append(line)}
 canvas.append(svg);
 for(const [k,l] of placed){
 const [x,y]=xy(k),pin=node('button','atlas-pin'+(k===current?' here':'')+(k===atlasSelected?' selected':'')+(!l.visited?' unvisited':''));pin.type='button';pin.style.left=x+'px';pin.style.top=y+'px';
 const name=l.name.toLowerCase(),symbol=/inn|tavern|market|city|village|town/.test(name)?'⌂':/cave|dungeon|ruin|crypt/.test(name)?'◆':/tower|castle|fort|gate/.test(name)?'♜':/harbor|dock|river|port/.test(name)?'⚓':'✦';
 pin.append(node('span','atlas-symbol',symbol),node('span','atlas-name',l.name));pin.setAttribute('aria-label',l.name+(k===current?', current location':l.visited?', visited':', discovered but unvisited'));pin.setAttribute('aria-pressed',String(k===atlasSelected));
 pin.onclick=()=>{atlasSelected=k;renderWorldMap(w)};canvas.append(pin)
 }
 map.append(canvas);map.scrollLeft=sx;map.scrollTop=sy;
 const detail=$('atlasDetail');detail.replaceChildren();const l=w.locations[atlasSelected];if(!l)return;
 detail.append(node('h3','',l.name),node('p','',atlasSelected===current?'Current party location':l.visited?'Previously visited':'Discovered · not visited'),node('p','',l.description||'No description recorded yet.'));
 const key=state.location_art?.[atlasSelected];const art=artImage(key,l.name,localSceneArt(l.name));art.className='atlas-location-art';detail.append(art);
 const links=(w.routes||[]).filter(e=>e.includes(atlasSelected)).map(e=>e.find(k=>k!==atlasSelected));detail.append(node('small','','Known routes: '+(links.map(k=>w.locations[k]?.name||k).join(', ')||'None recorded')));
 if(atlasSelected!==current&&l.visited&&links.includes(current)){const dest=atlasSelected,b=node('button','','Travel here · 3 hours');b.disabled=!!state.combat||!canAct();b.onclick=()=>{if(confirm('Travel with the party to '+l.name+'?'))mechanic('travel',{destination:dest})};detail.append(b)}else if(atlasSelected!==current)detail.append(node('p','','Explore through the story or travel via a connected location.'));
 if(state.art_enabled&&state.mine.length){const dest=atlasSelected,b=node('button','','Illustrate location');b.disabled=sceneArtBusy;b.onclick=()=>illustrate('location',dest,'atlasArtStatus');detail.append(b)}
}
$('atlasZoomIn').onclick=()=>{atlasZoom=Math.min(1.6,atlasZoom+.2);if(state)renderWorldMap(state.world)};
$('atlasZoomOut').onclick=()=>{atlasZoom=Math.max(.6,atlasZoom-.2);if(state)renderWorldMap(state.world)};
$('atlasCenter').onclick=()=>{if(!state)return;const current=Object.entries(state.world.locations).find(([k,l])=>l.name===state.world.location)?.[0];if(current)atlasSelected=current;renderWorldMap(state.world);const pin=$('worldMap').querySelector('.atlas-pin.here');if(pin){const map=$('worldMap');map.scrollLeft=pin.offsetLeft-map.clientWidth/2;map.scrollTop=pin.offsetTop-map.clientHeight/2}};
function renderCivilization(){
 const box=$('civilizationPanel');box.replaceChildren();
 const region=state.local_civilization,p=state.mine.length?state.players[Number($('actor').value)]:null;
 if(!region){box.append(node('p','','Explore a location to discover its civilization.'));return}
 const card=node('div','character-card');card.append(node('h3','',state.world.location+' · '+region.region),node('p','','Influence: '+region.faction),meter('Prosperity',region.prosperity,100),node('p','',region.event+' · Market '+region.market+'% of base price'),node('p','','Abundant resources: '+region.resources.join(', ')));box.append(card);
 const blocked=!p||!!state.combat||p.hp<=0;
 const button=(parent,label,op,extra,disabled=false)=>{const b=node('button','',label);b.disabled=blocked||disabled;b.onclick=()=>{if(confirm(label+'?'))mechanic(op,extra)};parent.append(b)};
 box.append(node('h3','','Factions'));
 for(const [name,spec] of Object.entries(state.factions||{})){const row=node('div','character-card');row.append(node('strong','',name+(p?.faction===name?' · Member':'')),node('p','',spec.description),node('p','','Standing: '+(p?.faction_rep?.[name]||0)+' / 100 · Rival: '+spec.rival));if(p?.faction===name)button(row,'Leave faction','leave_faction',{});else if(name===region.faction&&!p?.faction)button(row,'Join '+name,'join_faction',{item:name});box.append(row)}
 box.append(node('h3','','Guild contract board'));
 if(p){const contract=p.contract||state.contract_offers?.[$('actor').value];if(contract){const row=node('div','character-card');row.append(node('strong','',contract.title),node('p','',contract.faction+' · '+contract.reward+' GP · '+contract.xp+' XP'),node('p','','Return to: '+(state.world.locations[contract.location]?.name||contract.location)));const progress=contract.kind==='delivery'?(p.items[contract.item]||0):contract.progress;row.append(node('p','','Progress: '+progress+'/'+contract.quantity));if(p.contract){const local=state.world.locations[contract.location]?.name===state.world.location;button(row,'Complete contract','complete_contract',{},!local||progress<contract.quantity);button(row,'Abandon contract','abandon_contract',{})}else button(row,'Accept contract','accept_contract',{});box.append(row)}else box.append(node('p','','No new contract available here today.'));box.append(node('small','','Completed contracts: '+p.contracts_done))}
 box.append(node('h3','','Regional news'));for(const b of (state.world.civilization?.bulletins||[]).slice(-12).reverse())box.append(node('p','','Day '+b.day+' · '+b.location+' — '+b.text));
}
function renderDungeon(){
 const box=$('dungeonPanel');box.replaceChildren();const d=state.dungeon,p=state.players[Number($('actor').value)],blocked=!!state.combat||!p||!canAct()||Number($('actor').value)!==state.active_player||currentLive.phase==='awaiting_roll';
 const button=(parent,label,op,item='',disabled=false)=>{const b=node('button','',label);b.type='button';b.disabled=blocked||disabled;b.dataset.dungeonBlocked=String(disabled);b.dataset.dungeonAction='1';b.onclick=()=>mechanic(op,{item});parent.append(b)};
 if(!d){box.append(node('p','','Explore a persistent eight-room dungeon near the current location. The party shares its discoveries.'));const select=node('select');select.setAttribute('aria-label','Dungeon theme');select.append(...(state.dungeon_themes||[]).map(x=>new Option(x,x)));box.append(select);const start=node('button','','Begin expedition');start.dataset.dungeonAction='1';start.disabled=blocked;start.onclick=()=>mechanic('dungeon_start',{item:select.value});box.append(start);
 for(const old of (state.dungeon_journal||[])){const card=node('div','character-card');card.append(node('strong','',old.theme+' · '+old.status),node('p','',old.origin));if(old.status!=='completed')button(card,'Resume expedition','dungeon_resume',old.id,old.origin!==state.world.location);box.append(card)}return}
 const room=d.rooms[d.current];box.append(node('h3','',d.theme+' · '+d.status),node('p','','Entrance: '+d.origin+' · Current room: '+room.name),node('p','','Discovered '+Object.keys(d.rooms).length+'/8 rooms · '+Object.values(d.rooms).filter(r=>r.cleared).length+' secured'));
 const ns='http://www.w3.org/2000/svg',map=document.createElementNS(ns,'svg');map.setAttribute('viewBox','0 0 600 300');map.setAttribute('width','100%');map.setAttribute('role','img');map.setAttribute('aria-label','Discovered dungeon rooms and passages');
 const shape=(tag,attrs)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));map.append(e);return e};
 const cx=r=>50+r.x*100,cy=r=>50+r.y*100;
 for(const [a,b] of d.edges){const x=d.rooms[a],y=d.rooms[b];if(x&&y)shape('line',{x1:cx(x),y1:cy(x),x2:cx(y),y2:cy(y),stroke:'#aa9873','stroke-width':5,'stroke-linecap':'round'})}
 for(const [id,r] of Object.entries(d.rooms)){const x=cx(r),y=cy(r);shape('rect',{x:x-38,y:y-30,width:76,height:60,rx:9,fill:r.cleared?'#354f43':r.visited?'#64443e':'#28343e',stroke:id===d.current?'#f0ce85':'#8c887d','stroke-width':id===d.current?4:1.5});const icon=shape('text',{x,y:y+5,'text-anchor':'middle',fill:'#f5e5c2','font-size':21});icon.textContent=id===d.current?'◆':r.cleared?'✓':r.visited?'!':'?';const label=shape('text',{x,y:y+44,'text-anchor':'middle',fill:'currentColor','font-size':10});label.textContent=r.name.length>19?r.name.slice(0,17)+'…':r.name}
 box.append(map,node('small','','Gold outline: party location · green: secured · ?: unexplored · !: unresolved'));
 const panel=node('div','character-card');panel.append(node('h3','',room.name),node('p','',room.cleared?'Room secured':room.kind==='trap'?'An active trap blocks the path.':room.kind==='puzzle'?'A magical seal blocks the passage.':room.kind==='combat'||room.kind==='boss'?'A hostile encounter guards the room.':'Unclaimed treasure awaits.'));
 if(!room.cleared){if(room.kind==='trap')button(panel,'Disarm trap (DEX check)','dungeon_disarm');if(room.kind==='puzzle'){panel.append(node('p','',room.clue));for(const answer of room.options)button(panel,answer,'dungeon_puzzle',answer)}if(['treasure','secret'].includes(room.kind))button(panel,'Claim treasure','dungeon_loot');if(['combat','boss'].includes(room.kind)&&!state.combat)button(panel,'Challenge guardian','dungeon_retry')}
 if(d.current==='2'&&room.cleared&&!d.secret_found)button(panel,'Search for hidden passage (WIS check)','dungeon_search');
 if(state.combat){const b=node('button','','Open combat');b.onclick=()=>selectView('combat');panel.append(b)}
 box.append(panel,node('h3','','Connected rooms'));
 for(const edge of d.edges){const other=edge[0]===Number(d.current)?edge[1]:edge[1]===Number(d.current)?edge[0]:null;if(other===null||!d.rooms[other])continue;const r=d.rooms[other];button(box,'Enter '+r.name,'dungeon_move',String(other),!room.cleared&&!r.visited)}
 if(d.current==='0'||d.status==='completed')button(box,'Leave dungeon','dungeon_leave');
}
function renderWorld(){renderDungeon();
 renderCivilization();
 const w=state.world;
 renderWorldMap(w);
 $('worldLocation').textContent='Current location: '+(w.location||'Not established');
 $('worldMemoryStatus').textContent='Memory recorded through turn '+w.memory_turn+' of '+state.turn+'. AI journal entries may be imperfect.';
 journalRows('worldQuests',Object.values(w.quests).sort((a,b)=>(a.status!=='active')-(b.status!=='active')||b.turn-a.turn),q=>q.name+' · '+q.status.toUpperCase()+'\n'+[q.objective,q.progress].filter(Boolean).join('\n'));
 const npcBox=$('worldNpcs');npcBox.replaceChildren();for(const [key,n] of Object.entries(w.npcs).sort((a,b)=>b[1].turn-a[1].turn)){const card=node('div','character-card');if(state.npc_art?.[key]){const img=artImage(state.npc_art[key],n.name,localSceneArt(n.location||w.location));img.className='atlas-location-art';card.append(img)}card.append(node('p','',[n.name,n.description,n.relationship?'Relationship: '+n.relationship:'','Reputation: '+(n.reputation||0)+'/10',n.location?'Last known location: '+n.location:''].filter(Boolean).join('\n')));npcBox.append(card)}if(!npcBox.children.length)npcBox.append(node('p','','Nothing recorded yet.'));
 journalRows('worldLocations',Object.values(w.locations).sort((a,b)=>b.turn-a.turn),l=>[l.name,l.description,l.visits?'Recorded visits: '+l.visits:''].filter(Boolean).join('\n'));
 journalRows('worldFacts',w.facts.slice().reverse(),x=>'Fact: '+x);
 journalRows('worldEvents',w.events.slice().reverse(),x=>'Event: '+x);
 journalRows('worldNotes',(w.party_notes||[]).slice().reverse(),x=>x);
}
$('saveWorldNote').onclick=()=>task(async()=>{const note=$('worldNote').value.trim();if(!note)return;state=await json('/api/world/note',{id:state.id,revision:state.revision,note});$('worldNote').value='';render();status('Party note saved')});

let diceTicker=null,visualCampaign='',activeView='story';
function selectView(view){
 activeView=view;
 $('storyWindow').hidden=view!=='story';
 for(const panel of document.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==view;
 for(const button of document.querySelectorAll('#gameNav [data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===view));
}
for(const button of document.querySelectorAll('#gameNav [data-view]'))button.onclick=()=>selectView(button.dataset.view);
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function meter(label,value,max,kind=''){
 const box=node('div','meter'),head=node('div','meter-head'),track=node('div','meter-track'),fill=node('div','meter-fill '+kind);
 head.append(node('span','',label),node('span','',value+'/'+max));
 fill.style.width=Math.max(0,Math.min(100,100*value/Math.max(1,max)))+'%';
 track.setAttribute('role','progressbar');track.setAttribute('aria-label',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(max));track.setAttribute('aria-valuenow',String(value));
 track.append(fill);box.append(head,track);return box;
}
function vitals(p){const box=node('div','vitals');box.append(meter('Health',p.hp,p.max_hp),meter('Energy',p.energy,p.max_energy,'energy'));return box}
function renderCompanions(p){
 const box=$('companionsPanel');box.replaceChildren();if(!p)return;
 const blocked=!!state.combat||p.hp<=0,roster=p.companions||[],region=state.local_civilization?.region;
 const btn=(parent,label,op,extra,disabled=false,confirmAction=false)=>{const b=node('button','',label);b.disabled=blocked||disabled;b.onclick=()=>{if(!confirmAction||confirm(label+'?'))mechanic(op,typeof extra==='function'?extra():extra)};parent.append(b)};
 box.append(node('p','','Roster '+roster.length+'/3 · One active companion. Companions act after the party and before enemies.'));
 for(const [i,pet] of roster.entries()){
 const spec=state.companion_catalog[pet.kind],card=node('div','character-card'),active=p.active_companion===i;
 card.append(node('h3','',pet.name+' · '+pet.kind+(active?' · Active':'')),node('p','','Level '+pet.level+' · '+pet.xp+' XP · '+spec.ability),meter('Health',pet.hp,pet.max_hp),meter('Energy',pet.energy,pet.max_energy),meter('Loyalty',pet.loyalty,100));
 if(pet.portrait){const img=node('img','atlas-location-art');img.src='/api/art/'+pet.portrait;img.alt=pet.name;card.append(img)}
 if(state.art_enabled){const b=node('button','','Advanced artwork description');b.onclick=()=>openAdvancedArt({kind:'companion',key:$('actor').value+':'+i,label:pet.name});card.append(b)}
 btn(card,'Make active','activate_companion',{companion_index:i},active);
 const name=node('input');name.value=pet.name;name.maxLength=60;name.setAttribute('aria-label','Companion name');card.append(name);btn(card,'Rename','rename_companion',()=>({companion_index:i,name:name.value}));
 const stance=node('select');stance.append(...['Assist','Ability','Guard','Rest'].map(x=>new Option(x,x)));stance.value=pet.stance;stance.setAttribute('aria-label','Combat stance');card.append(stance);btn(card,'Set combat stance','companion_stance',()=>({companion_index:i,item:stance.value}));
 card.append(node('small','','Assist: attack · Ability: use special (2 companion energy) · Guard: intercept damage · Rest: recover 2 energy'));
 const gear=node('select');gear.setAttribute('aria-label','Companion equipment');gear.append(new Option('No equipment',''));if(pet.gear)gear.append(new Option(pet.gear,pet.gear));for(const [k,n] of Object.entries(p.items)){if(n>0&&['weapon','armor'].includes(state.catalog[k]?.kind)&&(!Object.values(p.equipment).includes(k)||n>1)&&k!==pet.gear)gear.append(new Option(k,k))}gear.value=pet.gear||'';card.append(gear);btn(card,'Change equipment','companion_gear',()=>({companion_index:i,item:gear.value}));
 btn(card,'Bond · 1 healing herb','bond_companion',{companion_index:i},(p.items['Healing herb']||0)<1||pet.bond_day===state.world.day);
 btn(card,'Release companion','release_companion',{companion_index:i},false,true);box.append(card);
 }
 box.append(node('h3','','Recruit, tame or summon'));
 for(const [kind,spec] of Object.entries(state.companion_catalog||{})){if(kind==='Bonded companion')continue;const card=node('div','character-card');card.append(node('strong','',kind),node('p','',spec.ability+' · Level '+spec.level+' · '+(spec.region||'Any region')+' · '+(spec.cost?spec.cost+' GP':spec.material?'1 '+spec.material:'Free')));const name=node('input');name.placeholder='Optional companion name';name.maxLength=60;card.append(name);btn(card,'Recruit '+kind,'recruit_companion',()=>({item:kind,name:name.value}),roster.length>=3||roster.some(x=>x.kind===kind)||p.level<spec.level||p.gold<spec.cost||!!(spec.region&&region!==spec.region)||!!(spec.material&&!(p.items[spec.material]>0)));box.append(card)}
}
function renderProgression(p){
 renderCompanions(p);const box=$('progressionPanel');box.replaceChildren();if(!p)return;
 const blocked=!!state.combat;
 box.append(node('p','','Level '+p.level+' · '+p.xp+' XP · '+(100-p.xp%100)+' XP to next level'),meter('Level progress',p.xp%100,100),node('p','','Path: '+(p.path||'Not chosen')+' · Attribute points '+p.attribute_points+' · Talent points '+p.talent_points));
 const action=(label,op,extra,disabled=false)=>{const b=node('button','',label);b.disabled=blocked||disabled;b.onclick=()=>mechanic(op,extra);box.append(b)};
 if(!p.path)for(const [name,spec] of Object.entries(state.paths)){const b=node('button','',name+' · '+spec.ability);b.disabled=blocked;b.onclick=()=>{if(confirm('Permanently choose '+name+'?'))mechanic('choose_path',{item:name})};box.append(b)}
 else box.append(node('p','','Path ability: '+state.paths[p.path].ability+' · 3 energy'));
 if(p.path){box.append(node('h3','','Specialization · Level 3'));if(p.specialization){const spec=state.specializations[p.specialization];box.append(node('p','',''+p.specialization+' · '+spec.ability+' (4 energy)'),node('p','',spec.passive))}else for(const [name,spec] of Object.entries(state.specializations).filter(([n,x])=>x.path===p.path)){const card=node('div','character-card');card.append(node('strong','',name),node('p','',spec.ability+' · '+spec.passive));const b=node('button','','Choose '+name);b.disabled=blocked||p.level<3;b.onclick=()=>{if(confirm('Permanently specialize as '+name+'?'))mechanic('specialize',{item:name})};card.append(b);box.append(card)}box.append(node('h3','','Secondary path · Level 5'));if(p.secondary_path)box.append(node('p','',p.secondary_path+' · '+state.paths[p.secondary_path].ability+' (3 energy)'));else for(const [name,spec] of Object.entries(state.paths).filter(([n])=>n!==p.path)){const b=node('button','','Study '+name+' · '+spec.ability);b.disabled=blocked||p.level<5;b.onclick=()=>{if(confirm('Permanently add '+name+' as secondary path?'))mechanic('multiclass',{item:name})};box.append(b)}}
 for(const [name,value] of Object.entries(p.attributes))action('Increase '+name+' ('+value+')','attribute',{item:name},p.attribute_points<1||value>=20);
 box.append(node('h3','','Talent trees'));
 for(const [name,t] of Object.entries(state.talent_catalog))action(name+(p.talents.includes(name)?' — unlocked':' · Level '+t.level+(t.requires?' · Requires '+t.requires:'')+(t.description?' · '+t.description:'')),'talent',{item:name},p.talents.includes(name)||p.talent_points<1||p.level<t.level||!!(t.requires&&!p.talents.includes(t.requires)));
 if(p.talents.includes('Companion bond')&&!(p.companions||[]).length){const n=node('input');n.placeholder='Name your bonded companion';box.append(n);const b=node('button','','Create bonded companion');b.disabled=blocked;b.onclick=()=>mechanic('companion',{item:n.value});box.append(b)}
 if(p.path&&p.level>=2){const book=p.spellbook||[],capacity=p.level<3?1:p.level<5?2:p.level<7?3:4;box.append(node('h3','','Spellbook · '+book.length+'/'+capacity+' slots'),node('small','','Prepare one learned spell for combat. New effects unlock at level 4.'));for(const spell of book){action(spell.name+' · '+spell.effect+(spell.name===p.custom_spell?' · Prepared':' · Prepare'),'equip_spell',{item:spell.name},spell.name===p.custom_spell)}const n=node('input');n.placeholder='Name your custom spell';n.maxLength=60;const e=node('select');e.append(...['burning','poisoned','frozen',...(p.level>=4?['lightning','arcane','heal','guard']:[])].map(x=>new Option(x,x)));const replace=node('select');replace.append(new Option('Choose spell to replace',''),...book.map(x=>new Option(x.name,x.name)));replace.hidden=book.length<capacity;box.append(n,e,replace);const b=node('button','','Learn / replace spell and prepare it');b.disabled=blocked;b.onclick=()=>mechanic('learn_spell',{item:n.value,effect:e.value,replace:replace.value});box.append(b)}
}
let portraitBusy=false;
function characterPortrait(p){
 const wrap=node('div','gallery-portrait');
 if(/^[a-f0-9]{64}$/.test(p.portrait||'')){
  const img=node('img');img.alt='Portrait of '+p.name;img.src='/api/art/'+p.portrait;img.loading='lazy';img.onerror=()=>{img.remove();wrap.prepend(placeholderPortrait(p))};wrap.append(img)
 }else wrap.append(placeholderPortrait(p));
 wrap.append(node('div','gallery-caption',p.portrait?'Character portrait':(p.path||p.role||'Adventurer')+' · illustrated emblem'));return wrap
}
function placeholderPortrait(p){
 const colors={Warrior:'#ba795b',Mage:'#a68ad3',Rogue:'#77a897',Guardian:'#799fc5',Healer:'#c7b77e',Bard:'#bf89aa'},c=colors[p.path]||'#c3a471';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 210"><defs><radialGradient id="halo"><stop stop-color="'+c+'" stop-opacity=".6"/><stop offset="1" stop-color="#111b27" stop-opacity="0"/></radialGradient></defs><rect width="280" height="210" fill="#111b27"/><circle cx="140" cy="95" r="94" fill="url(#halo)"/><circle cx="140" cy="95" r="76" fill="none" stroke="'+c+'" opacity=".45"/><path d="M140 12L222 95 140 178 58 95Z" fill="none" stroke="'+c+'" opacity=".3"/><path d="M64 210Q71 158 108 147L116 133H164L172 147Q209 158 216 210Z" fill="#293849" stroke="'+c+'" stroke-width="2"/><path d="M103 81Q101 39 140 35Q179 39 177 81L169 122 140 144 111 122Z" fill="#182532" stroke="'+c+'" stroke-width="2"/><path d="M98 81Q93 36 140 22Q187 36 182 81L169 66 140 53 111 66Z" fill="#364557" stroke="'+c+'" stroke-width="2"/><path d="M112 94L128 89M152 89L168 94" stroke="'+c+'" stroke-width="2"/><path d="M108 148L140 174 172 148M140 174V209" stroke="'+c+'" stroke-width="3" fill="none"/><path d="M140 174L150 185 140 196 130 185Z" fill="'+c+'"/></svg>';
 const img=node('img','portrait-placeholder');img.alt='Illustrated character emblem';img.src='data:image/svg+xml,'+encodeURIComponent(svg);return img
}
async function generatePortrait(index,regenerate=false){
 if(portraitBusy||!state?.art_enabled||!state.mine.includes(index))return;
 const id=state.id;portraitBusy=true;$('portraitStatus').textContent='Generating portrait on host… DM actions are temporarily paused.';
 try{await json('/api/art',{id,kind:'character',key:String(index),regenerate});if(state?.id===id){state=await json('/api/campaign/'+id);render();$('portraitStatus').textContent='Portrait saved and shared with the party.'}}
 catch(e){if(state?.id===id)$('portraitStatus').textContent=e.message}
 finally{portraitBusy=false}
}

let sceneArtBusy=false,enemyHpSnapshot=new Map(),enemySnapshotCampaign='',enemySnapshotTurn=-1;
function artImage(key,alt,fallback){
 const im=node('img');im.alt=alt;im.src=/^[a-f0-9]{64}$/.test(key||'')?'/api/art/'+key:fallback;im.onerror=()=>{im.onerror=null;if(fallback)im.src=fallback};return im
}
function localSceneArt(location,battle=false){
 const l=String(location||'').toLowerCase(),inside=/inn|tavern|hall|library|archive|dungeon|cavern|cave|ruin|chapel|tower/.test(l),water=/harbor|dock|river|port|lake/.test(l);
 const sky=battle?'#4b2938':inside?'#3d394c':'#314a69';
 const terrain=inside?'<path d="M0 360V0H640V360M60 360V110Q60 20 150 20Q240 20 240 110V360M400 360V110Q400 20 490 20Q580 20 580 110V360" stroke="#20232c" stroke-width="36" fill="none"/><path d="M290 360V170Q320 104 350 170V360" fill="#777051" opacity=".6"/><path d="M0 300L320 230 640 300V360H0Z" fill="#1a222a"/>':'<circle cx="460" cy="70" r="36" fill="#e3c8a1"/><path d="M0 230L105 100 170 190 260 70 390 220 480 105 640 210V360H0Z" fill="#293b4d"/><path d="M0 260Q160 190 320 245T640 230V360H0Z" fill="#1b353e"/>'+(water?'<path d="M300 235Q460 275 260 360H430Q510 290 340 235Z" fill="#577c94"/>':'<path d="M300 240Q210 275 280 360H410Q320 290 340 240Z" fill="#6b6555"/>');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="'+sky+'"/><stop offset="1" stop-color="#101b27"/></linearGradient><radialGradient id="g"><stop stop-color="#d2a16a" stop-opacity=".4"/><stop offset="1" stop-color="#101b27" stop-opacity="0"/></radialGradient></defs><rect width="640" height="360" fill="url(#s)"/>'+terrain+'<ellipse cx="320" cy="200" rx="220" ry="180" fill="url(#g)"/><path d="M0 360V230L45 140 75 245 105 180 135 360ZM640 360V220L590 135 555 245 530 190 500 360Z" fill="#101d24"/></svg>';
 return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
function enemyFallback(e){
 const c=e.boss?'#d7a45e':'#a77b85';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 160"><defs><radialGradient id="h"><stop stop-color="'+c+'" stop-opacity=".5"/><stop offset="1" stop-color="#14212b" stop-opacity="0"/></radialGradient></defs><rect width="280" height="160" fill="#14212b"/><circle cx="140" cy="80" r="80" fill="url(#h)"/><path d="M64 160Q65 115 106 103L91 43 120 58 140 40 160 58 189 43 174 103Q215 115 216 160Z" fill="#25343e" stroke="'+c+'" stroke-width="2"/><path d="M111 83L131 90 114 98ZM169 83L149 90 166 98Z" fill="'+c+'"/><path d="M129 120L140 110 151 120" fill="none" stroke="'+c+'" stroke-width="2"/></svg>';
 return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
function renderSceneArt(){
 const location=state.world.location||'Uncharted realm',fallback=localSceneArt(location);
 const current=state.scene_art?.[String(state.turn)],old=Object.entries(state.scene_art||{}).filter(([k,v])=>v.location===location&&Number(k)<=state.turn).sort((a,b)=>Number(b[0])-Number(a[0]))[0]?.[1];
 const locationKey=Object.keys(state.world.locations||{}).find(k=>state.world.locations[k].name===location);const locationRecord=state.location_art?.[locationKey]?{key:state.location_art[locationKey],location}:null;const record=current?.location===location?current:old||locationRecord;
 const box=$('sceneArt');box.replaceChildren(artImage(record?.key,record?'Illustration of '+location:'Stylized environment',fallback));
 const caption=node('div','scene-art-caption',location);caption.append(node('small','',record?(current===record?'ILLUSTRATED SCENE':'EARLIER SCENE AT THIS LOCATION'):'ENVIRONMENT ART · BUILT-IN'));box.append(caption);
 $('illustrateScene').disabled=!state.art_enabled||!state.mine.length||sceneArtBusy;
 if(!sceneArtBusy)$('sceneArtStatus').textContent=state.art_enabled?(record?'Artwork saved':'Optional local illustration'):'Local generator not configured';
 const battle=$('battleArt');battle.hidden=!state.combat;battle.replaceChildren();
 if(state.combat){battle.append(artImage(state.combat.artwork,'Encounter artwork',localSceneArt(location,true)),node('div','scene-art-caption',state.combat.name))}
 $('illustrateBattle').disabled=!state.combat||!state.art_enabled||!state.mine.length||sceneArtBusy;
 const events=$('battleEvents');events.replaceChildren();
 const recent=state.log.filter(e=>e.speaker==='System'&&/damage|attack|miss|defeat|encounter|combat|critical|frozen|poison|burning|retreat/i.test(e.text)).slice(-6).reverse();
 for(const e of recent)events.append(node('p','combat-event',e.text));if(!recent.length)events.append(node('p','','No battle events recorded.'));
}
async function illustrate(kind,key='',statusId='sceneArtStatus'){
 if(sceneArtBusy||!state?.art_enabled||!state.mine.length)return;
 const id=state.id;sceneArtBusy=true;$(statusId).textContent='Generating artwork; DM actions temporarily paused…';$('illustrateScene').disabled=true;$('illustrateBattle').disabled=true;
 try{await json('/api/art',{id,kind,key});if(state?.id===id){state=await json('/api/campaign/'+id);sceneArtBusy=false;render();$(statusId).textContent='Artwork saved and shared.'}}
 catch(e){if(state?.id===id)$(statusId).textContent=e.message}
 finally{sceneArtBusy=false;if(state?.id===id){$('illustrateScene').disabled=!state.art_enabled||!state.mine.length;$('illustrateBattle').disabled=!state.combat||!state.art_enabled||!state.mine.length}}
}
$('illustrateScene').onclick=()=>illustrate('scene');
$('illustrateBattle').onclick=()=>illustrate('battle','','battleArtStatus');

function renderVisuals(){
 if(!state||state.phase!=='active')return;
 document.body.classList.add('in-adventure');
 if(visualCampaign!==state.id){visualCampaign=state.id;selectView('story')}
 const p=state.mine.length?state.players[Number($('actor').value)]:null;
 $('heroLocation').textContent=state.world.location||'Location not established';
 $('sceneTitle').textContent=state.world.location||state.title;
 $('sceneTurn').textContent='Chapter in progress · Turn '+state.turn;
 $('heroVitals').replaceChildren();
 if(p){if(/^[a-f0-9]{64}$/.test(p.portrait||'')){const img=node('img','hero-portrait');img.alt='';img.src='/api/art/'+p.portrait;$('heroVitals').append(img)}const identity=node('div','hero-identity');identity.append(node('strong','',p.name+' · Lv '+p.level),node('span','',p.gold+' GP'));$('heroVitals').append(identity,vitals(p))}
 renderSceneArt();
 const feed=$('storyFeed');feed.replaceChildren();
 for(const entry of state.log.filter(e=>e.speaker==='Dungeon Master').slice(-1)){
 const dm=entry.speaker==='Dungeon Master',system=['Dice','System'].includes(entry.speaker);
 const card=node('article','story-entry '+(dm?'dm':system?'system':'player'));
 card.append(node('div','speaker',entry.speaker),node('p','',entry.text.replace(/\s*\[voice:[^\]]+\]/gi,'')));
 if(dm){const b=node('button','','🔊 Read aloud');b.type='button';b.onclick=()=>readSpeech(entry.text);card.append(b)}
 feed.append(card);
 }
 renderProgression(p);
 const cards=$('characterCards');cards.replaceChildren();
 state.players.forEach((p,i)=>{
 const card=node('article','character-card');
 card.append(characterPortrait(p));
 card.append(node('small','',state.mine.includes(i)?'YOUR CHARACTER':state.claimed.includes(i)?'PARTY MEMBER':'UNCLAIMED'),node('h3','',p.name),node('div','',p.species+' · '+p.role+' · Level '+p.level),vitals(p),meter('XP to next level',p.xp%100,100,'xp'));
 const grid=node('div','stat-grid');for(const [k,v] of Object.entries(p.attributes)){const tile=node('div','stat-tile');tile.append(node('small','',k.slice(0,3).toUpperCase()),node('strong','',String(v)),node('small','',signed(mod(v))));grid.append(tile)}card.append(grid,node('p','','Signature: '+(p.ability||'None')),node('p','','Skills: '+(p.skills.join(', ')||'None')),node('p','',p.gold+' GP · '+(p.background||'No background recorded')));const details=node('details');details.append(node('summary','','Character details'),node('p','','Appearance: '+(p.appearance||'Not described')),node('p','','Path: '+(p.path||'Not chosen')),node('p','','Weapon: '+(p.equipment.weapon||'None')),node('p','','Armor: '+(p.equipment.armor||'None')),node('p','','Companion: '+(p.companions?.[p.active_companion]?.name||'None')),node('p','','Talents: '+(p.talents.join(', ')||'None')),node('p','','Specialization: '+(p.specialization||'None')+' · Secondary path: '+(p.secondary_path||'None')));card.append(details);if(state.mine.includes(i)){const controls=node('div','gallery-actions'),b=node('button','',p.portrait?'Regenerate portrait':'Generate character portrait');b.disabled=!state.art_enabled||portraitBusy;b.onclick=()=>generatePortrait(i,!!p.portrait);controls.append(b);if(state.art_enabled){const custom=node('button','','Advanced artwork description');custom.disabled=studioArtBusy;custom.onclick=()=>openAdvancedArt({kind:'character',key:String(i),label:p.name});controls.append(custom)}if(!state.art_enabled)controls.append(node('small','','Local image generator not configured.'));card.append(controls)}cards.append(card)
 });
 const enemy=$('enemyCard');enemy.replaceChildren();
 if(enemySnapshotCampaign!==state.id||!state.combat){enemyHpSnapshot.clear();enemySnapshotCampaign=state.id;enemySnapshotTurn=-1}
 if(state.combat){const c=state.combat;enemy.append(node('h3','','Battle round '+c.battle_round));for(const e of c.enemies||[]){const card=node('article','character-card'+(e.boss?' boss-card':'')+(e.hp<=0?' defeated-card':''));const ek=e.id+':'+e.name,oldHp=enemyHpSnapshot.get(ek);if(enemySnapshotTurn!==state.turn&&oldHp!==undefined&&oldHp>e.hp)card.classList.add('combat-hit');enemyHpSnapshot.set(ek,e.hp);const portrait=node('div','enemy-art'),img=artImage(state.enemy_art?.[e.name],e.name,enemyFallback(e));if(!state.enemy_art?.[e.name])img.className='fallback-enemy';portrait.append(img);card.append(portrait);if(state.art_enabled&&state.mine.length){const art=node('button','','Illustrate enemy');art.disabled=sceneArtBusy;art.onclick=()=>illustrate('enemy',e.id,'battleArtStatus');card.append(art)}card.append(node('small','',e.hp<=0?'DEFEATED':e.boss?'BOSS':'HOSTILE'),node('h3','',e.name),meter('Enemy health',e.hp,e.max_hp),node('p','','Attack '+e.attack+' · '+(e.tactic||'brute')+(e.boss?' · Boss':'') ),node('p','','Weakness: '+(e.weakness||'None')+' · Resistance: '+(e.resistance||'None')),node('p','',e.boss?(c.battle_round%3===0?'Warning: sweeping attack this round — defend!':e.hp*2<=e.max_hp?'Enraged: increased attack':'Sweeping attack every third round'):''),node('p','','Status: '+(Object.entries(e.statuses||{}).filter(([k,v])=>v>0).map(([k,v])=>k+' '+v).join(', ')||'None')));if(e.hp>0){const b=node('button','','Target & attack');b.disabled=!canAct();b.onclick=()=>{if(!canAct())return;selectView('story');$('check').value='Combat attack';$('combatTarget').value=e.id;$('action').value='I attack '+e.name+'.';previewCheck()};card.append(b)}enemy.append(card)}enemySnapshotTurn=state.turn}
 $('combatAct').disabled=!state.combat||!p;
}
for(const [id,check,action] of [['tacticalTaunt','Taunt','I draw the enemy attacks and brace.'],['tacticalExpose','Expose weakness','I expose the targeted enemy’s weakness.'],['tacticalPrepare','Prepare','I prepare my next attack.'],['tacticalSweep','Sweep attack','I sweep through the enemy group.']])$(id).onclick=()=>{if(!state?.combat||!canAct())return;selectView('story');$('check').value=check;$('action').value=action;previewCheck()};
$('combatAct').onclick=()=>{if(!state?.combat||!canAct())return;selectView('story');$('check').value='Combat attack';previewCheck();$('action').focus()};

let currentLive={};
let activeSettingsKey='',activeSettingsDirty=false;
function renderActiveSettings(){
 $('activeSettings').hidden=!state.is_host;
 if(!state.is_host)return;
 if(activeSettingsKey===state.id&&activeSettingsDirty)return;
 const box=$('activeSettingsFields');box.replaceChildren();
 for(const [key,ids] of Object.entries(settingFields)){
 const src=$(ids[1]),label=document.createElement('label'),input=src.cloneNode(true);
 input.id='active_'+key;input.value=state.settings[key];label.textContent={dm_control:'Dungeon Master',tone:'Personality',chaos:'World chaos',difficulty:'Difficulty',freedom:'Creative freedom',length:'Response length',custom:'Custom style'}[key];input.addEventListener('input',()=>{activeSettingsDirty=true});label.append(input);box.append(label);
 }
 activeSettingsKey=state.id;activeSettingsDirty=false;
}
$('saveActiveSettings').onclick=()=>task(async()=>{const settings=Object.fromEntries(Object.keys(settingFields).map(k=>[k,k==='chaos'?Number($('active_'+k).value):$('active_'+k).value]));state=await json('/api/campaign/settings',{id:state.id,settings});activeSettingsDirty=false;render();status('Campaign settings saved for next action')});
function canAct(){
 return !!(state&&state.phase==='active'&&state.active_player!==null&&state.mine.includes(state.active_player)&&!state.human_pending&&!artInProgress()&&!['deciding','narrating','remembering'].includes(currentLive.phase));
}
function renderTurn(live){
 if(!state||state.phase!=='active'||$('game').hidden)return;
 currentLive=live||{};
 const active=state.active_player,who=active===null?'No eligible player':state.players[active]?.name||'Unknown';
 const resolving=['deciding','narrating','remembering'].includes(currentLive.phase);const waiting=currentLive.phase==='awaiting_roll'&&currentLive.turn===state.turn;
 const mine=state.mine.includes(active);
 $('turnBanner').textContent='Round '+state.round+' · '+(resolving?(currentLive.name||who)+(currentLive.phase==='remembering'?' — saving world memory':currentLive.phase==='deciding'?' — DM evaluating action':' — DM composing complete narration'):mine?'Your turn: '+who:who+'’s turn');
 const order=$('turnOrder');order.replaceChildren();
 (state.combat&&state.initiative_order?.length?state.initiative_order:state.players.map((_,i)=>i)).forEach(i=>{const p=state.players[i],c=state.combat;const el=node('span','turn-chip'+(i===active?' current':''),p.name+(c?' · Init '+(c.initiative?.[i]??'—')+(c.acted.includes(i)?' ✓':''):'')+(p.hp<=0?' (down)':!state.claimed.includes(i)?' (unclaimed)':''));order.append(el)});
 if(mine&&$('actor').value!==String(active)&&!busy&&!pendingRoll){$('actor').value=String(active);renderChecks();renderMechanics();renderVisuals()}
 const allowed=canAct()&&!busy&&!pendingRoll;
 for(const b of document.querySelectorAll('[data-dungeon-action]'))b.disabled=!allowed||waiting||!!state.combat||Number($('actor').value)!==state.active_player||b.dataset.dungeonBlocked==='true';
 $('send').disabled=!allowed;$('passTurn').disabled=!allowed;$('action').disabled=!allowed||waiting;$('check').disabled=!allowed||waiting;$('combatTarget').disabled=!allowed||waiting;$('allyTarget').disabled=!allowed||waiting;$('send').textContent=waiting&&mine?'Open requested dice roll':'Submit action to DM';
 $('combatAct').disabled=!allowed||!state.combat;for(const id of ['tacticalTaunt','tacticalExpose','tacticalPrepare','tacticalSweep'])$(id).disabled=!allowed||waiting||!state.combat||(id==='tacticalSweep'&&(state.players[active]?.energy||0)<2);
 $('turnHint').textContent=state.human_pending?'Waiting for the human Dungeon Master to resolve the action.':artInProgress()?'Artwork rendering; wait for the artist to finish.':resolving?'Waiting for the Dungeon Master to finish.':waiting?(mine?'DM requests '+currentLive.check+'. Roll or pass.':'Waiting for '+who+' to roll.'):mine?'You may act or pass.':'Wait for your character’s turn.';
 const show=!!currentLive.phase&&currentLive.turn>=state.turn-(resolving?1:0);
 $('sharedLive').hidden=!show;$('storyFeed').hidden=show;
 if(show){
 $('sharedSpeaker').textContent=(currentLive.name||'Player')+' · LIVE ACTION';
 $('sharedAction').textContent=currentLive.action||'';
 const e=currentLive.roll;
 $('sharedRoll').textContent=e?.type==='no_roll'?'No roll required':e?e.check+': D20 '+e.value+' '+signed(e.bonus)+' = '+e.total+' (target '+e.dc+') — '+e.outcome:waiting?'DM requests '+currentLive.check+' — '+(currentLive.reason||''):'';
 const win=$('storyWindow'),atBottom=win.scrollHeight-win.scrollTop-win.clientHeight<45;const newText=(currentLive.text||'').replace(/\s*\[voice:[^\]]+\]/gi,'');if($('sharedText').textContent!==newText){$('sharedText').textContent=newText;if(atBottom)win.scrollTop=win.scrollHeight}
 $('sharedPhase').textContent=currentLive.error||(currentLive.phase==='remembering'?'Narration complete · updating world memory':currentLive.phase==='narrating'?'Dungeon Master is narrating…':currentLive.phase==='deciding'?'DM is deciding whether a roll is needed…':waiting?'Waiting for dice roll':'');
 }
}
$('passTurn').onclick=()=>{if(!canAct()||busy||pendingRoll)return;task(async()=>{state=await json('/api/pass',{id:state.id,turn:state.turn});$('action').value='';render();status('Turn passed')})};

let oracleKey='',oracleRendered='',oracleBusy=false;
function renderOracle(){
 if(!state||state.phase!=='active')return;
 $('testCoach').hidden=!state.test_mode;
 if(oracleKey!==state.id){oracleKey=state.id;oracleRendered='';$('coachMode').checked=true;$('oraclePanel').hidden=true;$('oracleToggle').setAttribute('aria-expanded','false');$('oracleQuestion').value='';$('oracleStatus').textContent=''}
 const history=state.oracle||[],signature=JSON.stringify(history);
 if(signature!==oracleRendered){
  oracleRendered=signature;const box=$('oracleHistory');box.replaceChildren();
  for(const e of history){const article=document.createElement('article');article.append(node('small','',e.name+' · Turn '+e.turn),node('p','',e.question),node('p','','Oracle: '+e.answer));box.append(article)}box.scrollTop=box.scrollHeight;
 }
 $('oracleSend').disabled=oracleBusy||!state.mine.length;
}
$('oracleToggle').onclick=()=>{const panel=$('oraclePanel');panel.hidden=!panel.hidden;$('oracleToggle').setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)renderOracle()};
$('oracleSend').onclick=async()=>{
 if(oracleBusy||!state||!state.mine.length)return;
 const cid=state.id,question=$('oracleQuestion').value.trim();if(!question)return;
 oracleBusy=true;$('oracleSend').disabled=true;$('oracleStatus').textContent='The Oracle is listening…';
 try{const next=await json('/api/oracle',{id:cid,question,coach:!!state.test_mode&&$('coachMode').checked});if(state?.id===cid){if(next.revision>=state.revision)state=next;$('oracleQuestion').value='';$('oracleStatus').textContent='Answer shared with the party.';render()}}
 catch(e){if(state?.id===cid)$('oracleStatus').textContent=e.message}
 finally{oracleBusy=false;if(state?.id===cid)renderOracle()}
};


// Optional standard-mapped Xbox/gamepad navigation. No automatic game actions.
(()=>{
 if(!navigator.getGamepads)return;
 let previous=[],padIndex=-1,last=0,shown=false;
 const hint=$('controllerHint');
 const visible=e=>!!e&&!e.closest('[hidden]')&&e.getClientRects().length>0;
 const scrollable=e=>visible(e)&&e.scrollHeight>e.clientHeight+2;
 const move=(e,dy)=>{if(dy)e.scrollBy({top:dy,behavior:'instant'})};
 function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(40,now-last||16);last=now;
  if(document.hidden){previous=[];padIndex=-1;return}
  let pads;try{pads=Array.from(navigator.getGamepads())}catch{return}
  const pad=pads.find(p=>p&&p.connected&&p.mapping==='standard');
  if(!pad){if(shown){hint.hidden=true;shown=false}previous=[];padIndex=-1;return}
  if(!shown){hint.hidden=false;shown=true}
  const buttons=pad.buttons.map(b=>b.pressed);
  const fresh=padIndex!==pad.index;
  const edge=i=>!fresh&&buttons[i]&&!previous[i];
  const axis=i=>{const v=pad.axes[i]||0;return Math.abs(v)>0.20?Math.sign(v)*(Math.abs(v)-0.20)/0.80:0};
  const dialog=document.querySelector('dialog[open]');
  const page=dialog||document.scrollingElement;
  const active=document.activeElement;
  const typing=active&&active.matches('input:not([type=checkbox]),textarea,select');
  const dpad=(buttons[13]?1:0)-(buttons[12]?1:0);
  if(!typing){
   move(page,(axis(1)+dpad)*dt*0.72);
   const nested=dialog||[ $('oracleHistory'),$('storyWindow'),$('log') ].find(scrollable)||page;
   move(nested,axis(3)*dt*0.85);
   if(!dialog&&state?.phase==='active'&&visible($('game'))){
    const tabs=Array.from(document.querySelectorAll('#gameNav [data-view]'));
    const direction=(edge(5)?1:0)-(edge(4)?1:0);
    if(direction&&tabs.length){let i=tabs.findIndex(b=>b.dataset.view===activeView);selectView(tabs[(i+direction+tabs.length)%tabs.length].dataset.view)}
   }
   // A only rolls an explicitly requested die. It cannot submit or delete anything.
   const roll=$('rollDice');
   if(dialog&&edge(0)&&visible(roll)&&!roll.disabled&&pendingRoll)roll.click();
  }
  previous=buttons;padIndex=pad.index;
 }
 requestAnimationFrame(frame);
})();
