
/* DubTogether — refreshed app.js */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const state = {
  room:null,isHost:false,players:[],clipUrl:null,clipName:"",
  clipFile:null,clipStart:0,clipEnd:null,roles:{},recordings:{},
  myBlob:null,mediaRecorder:null,chunks:[],votes:{},myVote:null,
  supabase:null,channel:null,
  playerId:Math.random().toString(36).slice(2,9),
  displayName:localStorage.getItem("dub_name") || `Player-${Math.floor(100+Math.random()*900)}`
};

const ROLE_NAMES=["Character 1","Character 2","Character 3","Narrator","Extra"];
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function setStatus(t){
  const el=$("#connection");
  if(el)el.innerHTML=`<i></i> ${escapeHtml(t)}`;
}
function showView(id){
  $$(".view").forEach(v=>v.classList.remove("active"));
  const el=$("#"+id);
  if(el)el.classList.add("active");
}
function code(){return Math.random().toString(36).slice(2,8).toUpperCase();}
function initSupabase(){
  const url=window.DUB_SUPABASE_URL;
  const key=window.DUB_SUPABASE_ANON_KEY;
  if(url&&key&&window.supabase){
    state.supabase=window.supabase.createClient(url,key);
    setStatus("Cloud enabled");
  }
}
function localPlayer(){
  return {id:state.playerId,name:state.displayName,role:""};
}
function renderPlayers(){
  $("#players").innerHTML=state.players.map(p=>
    `<div class="player"><span class="avatar">${escapeHtml((p.name||"P")[0].toUpperCase())}</span>${escapeHtml(p.name)}${p.id===state.playerId?' <span class="hint">(you)</span>':''}</div>`
  ).join("");
  $("#playerCount").textContent=`${state.players.length}/8`;
  $("#hostLabel").textContent=state.isHost?"HOST":"PLAYER";
}
function renderRoles(){
  if(!state.players.length){
    $("#roles").innerHTML='<p class="hint">No players yet.</p>';
    return;
  }
  $("#roles").innerHTML=state.players.map(p=>{
    const current=state.roles[p.id]||"";
    return `<div class="role-row"><span>${escapeHtml(p.name)}${p.id===state.playerId?' (you)':''}</span><select data-role="${p.id}" ${state.isHost?'':'disabled'}><option value="">Unassigned</option>${ROLE_NAMES.map(r=>`<option ${r===current?'selected':''}>${r}</option>`).join("")}</select></div>`;
  }).join("");

  $$("#roles select").forEach(sel=>sel.addEventListener("change",async()=>{
    state.roles[sel.dataset.role]=sel.value;
    updateMyRole();
    broadcast({type:"roles",roles:state.roles});
    if(state.supabase){
      const {error}=await state.supabase.from("dub_players")
        .update({role:sel.value})
        .eq("room_code",state.room)
        .eq("player_id",sel.dataset.role);
      if(error)console.error(error);
    }
  }));
  updateMyRole();
}
function updateMyRole(){
  const role=state.roles[state.playerId];
  $("#myRole").textContent=`Your role: ${role||"not assigned"}`;
  $("#recordBtn").disabled=!role||!state.clipUrl;
}
function roomStart(isHost,roomCode){
  state.room=roomCode;
  state.isHost=isHost;
  state.players=[localPlayer()];
  $("#roomCode").textContent=roomCode;
  $("#roomTitle").textContent=isHost?"Your dubbing room":"Joined room";
  renderPlayers();
  renderRoles();
  showView("room");
  if(state.supabase)connectRoom(roomCode);
  else setStatus("Demo mode");
}
async function createRoom(){
  if(!state.supabase){
    alert("Cloud connection is unavailable. Check config.js and reload.");
    return;
  }
  const name=prompt("What's your display name?",state.displayName);
  if(name===null)return;
  state.displayName=name.trim().slice(0,24)||"Player";
  localStorage.setItem("dub_name",state.displayName);

  const roomCode=code();
  const {error}=await state.supabase.from("dub_rooms")
    .insert({code:roomCode,host_id:state.playerId});
  if(error){
    alert("Couldn't create room: "+error.message);
    return;
  }
  roomStart(true,roomCode);
}
async function joinRoom(){
  const c=$("#joinCode").value.trim().toUpperCase();
  if(c.length!==6){
    alert("Enter a six-character room code.");
    return;
  }
  if(!state.supabase){
    alert("Cloud connection is unavailable. Check config.js and reload.");
    return;
  }
  const {data,error}=await state.supabase.from("dub_rooms")
    .select("*").eq("code",c).maybeSingle();
  if(error||!data){
    alert("Room not found. Check the code and try again.");
    return;
  }
  const name=prompt("What's your display name?",state.displayName);
  if(name===null)return;
  state.displayName=name.trim().slice(0,24)||"Player";
  localStorage.setItem("dub_name",state.displayName);
  roomStart(false,c);
  if(data.clip_url){
    state.clipUrl=data.clip_url;
    state.clipName=data.clip_name||"Shared scene";
    state.clipStart=Number(data.clip_start)||0;
    state.clipEnd=data.clip_end;
    loadVideo(state.clipUrl,state.clipName);
  }
}
async function connectRoom(roomCode){
  const player=localPlayer();
  const {error:playerError}=await state.supabase.from("dub_players")
    .upsert({
      room_code:roomCode,
      player_id:player.id,
      display_name:player.name
    },{onConflict:"room_code,player_id"});

  if(playerError){
    setStatus("Database setup needed");
    console.error(playerError);
    alert("Supabase setup issue: "+playerError.message);
    return;
  }

  const [{data:people},{data:room},{data:recs},{data:votes}]=await Promise.all([
    state.supabase.from("dub_players").select("player_id,display_name,role").eq("room_code",roomCode),
    state.supabase.from("dub_rooms").select("*").eq("code",roomCode).maybeSingle(),
    state.supabase.from("dub_recordings").select("*").eq("room_code",roomCode),
    state.supabase.from("dub_votes").select("*").eq("room_code",roomCode)
  ]);

  if(room?.host_id===state.playerId)state.isHost=true;
  state.players=(people||[]).map(p=>({id:p.player_id,name:p.display_name}));
  state.roles={};
  (people||[]).forEach(p=>{if(p.role)state.roles[p.player_id]=p.role;});

  (recs||[]).forEach(r=>{
    let url=r.audio_url;
    if(!url&&r.object_path){
      url=state.supabase.storage.from("dub-audio").getPublicUrl(r.object_path).data.publicUrl;
    }
    if(url)state.recordings[r.player_id]={
      name:r.display_name||r.player_name||"Player",
      role:r.role,url
    };
  });
  (votes||[]).forEach(v=>{
    state.votes[v.voter_id]=v.target_id||v.target_player_id;
  });

  if(room?.clip_url){
    state.clipUrl=room.clip_url;
    state.clipName=room.clip_name||"Shared scene";
    state.clipStart=Number(room.clip_start)||0;
    state.clipEnd=room.clip_end;
    loadVideo(state.clipUrl,state.clipName);
  }

  renderPlayers();
  renderRoles();
  updateRound();
  renderResults();

  state.channel=state.supabase.channel("room:"+roomCode,{
    config:{broadcast:{self:false},presence:{key:state.playerId}}
  });
  state.channel.on("broadcast",{event:"game"},({payload})=>handleRemote(payload));
  state.channel.on("presence",{event:"sync"},()=>{
    const pres=state.channel.presenceState();
    const others=Object.values(pres).flat().map(x=>x.player).filter(Boolean);
    const map=new Map(state.players.map(p=>[p.id,p]));
    map.set(state.playerId,localPlayer());
    others.forEach(p=>map.set(p.id,p));
    state.players=[...map.values()].slice(0,8);
    renderPlayers();
    renderRoles();
  });
  await state.channel.subscribe(async status=>{
    if(status==="SUBSCRIBED"){
      await state.channel.track({player});
      setStatus("Connected · "+roomCode);
      broadcast({type:"hello",player});
    }
  });
}
function broadcast(payload){
  if(state.channel)state.channel.send({type:"broadcast",event:"game",payload});
}
function handleRemote(msg){
  if(!msg)return;
  if(msg.type==="hello"){
    if(!state.players.some(p=>p.id===msg.player.id)){
      state.players.push(msg.player);
      renderPlayers();
      renderRoles();
    }
    if(state.isHost){
      broadcast({
        type:"snapshot",roles:state.roles,clipUrl:state.clipUrl,
        clipName:state.clipName,clipStart:state.clipStart,
        clipEnd:state.clipEnd,recordings:state.recordings
      });
    }
  }
  if(msg.type==="snapshot"){
    state.roles=msg.roles||state.roles;
    if(msg.clipUrl){
      state.clipUrl=msg.clipUrl;
      state.clipName=msg.clipName;
      state.clipStart=msg.clipStart||0;
      state.clipEnd=msg.clipEnd;
      loadVideo(msg.clipUrl,msg.clipName);
    }
    Object.assign(state.recordings,msg.recordings||{});
    renderRoles();
    updateRound();
  }
  if(msg.type==="roles"){
    state.roles=msg.roles||{};
    renderRoles();
  }
  if(msg.type==="clip"){
    state.clipUrl=msg.url;
    state.clipName=msg.name;
    state.clipStart=msg.start||0;
    state.clipEnd=msg.end??null;
    loadVideo(msg.url,msg.name);
    $("#clipStatus").textContent="Shared scene: "+msg.name;
    updateMyRole();
  }
  if(msg.type==="recording"){
    state.recordings[msg.playerId]={name:msg.name,url:msg.url,role:msg.role};
    updateRound();
  }
  if(msg.type==="vote"){
    state.votes[msg.playerId]=msg.target;
    renderResults();
  }
  if(msg.type==="voting")openVoteUI();
}
function setClip(url,name,file=null){
  state.clipUrl=url;
  state.clipName=name;
  state.clipFile=file;
  state.clipStart=0;
  state.clipEnd=null;
  loadVideo(url,name);
  $("#trimStart").value=0;
  $("#trimEnd").value="";
  $("#clipStatus").textContent="Selected: "+name;
  $("#roundStatus").textContent="Scene selected";
  updateMyRole();
  $("#startPlayback").disabled=false;
  $("#openVoting").disabled=false;
}
function loadVideo(url,name){
  const v=$("#sceneVideo");
  v.src=url;
  v.load();
  $("#videoEmpty").classList.add("hidden");
  $("#clipDuration").textContent=name||"Clip loaded";
  v.onloadedmetadata=()=>{
    if(!$("#trimEnd").value)
      $("#trimEnd").value=Number.isFinite(v.duration)?v.duration.toFixed(1):"";
  };
}
function applyTrim(){
  state.clipStart=Math.max(0,Number($("#trimStart").value)||0);
  const end=Number($("#trimEnd").value);
  state.clipEnd=end>state.clipStart?end:null;
}
async function saveClip(){
  if(!state.clipUrl)return alert("Choose a clip first.");
  if(state.clipFile)return alert("A video selected from your phone is local-only right now. Use a direct MP4/WebM URL that all players can access.");
  applyTrim();
  $("#clipStatus").textContent=`Scene saved: ${state.clipName} (${state.clipStart}s–${state.clipEnd??"end"}s)`;
  $("#roundStatus").textContent="Ready to record";
  const {error}=await state.supabase.from("dub_rooms")
    .update({
      clip_url:state.clipUrl,clip_name:state.clipName,
      clip_start:state.clipStart,clip_end:state.clipEnd
    }).eq("code",state.room);
  if(error)alert("Scene could not be saved: "+error.message);
  broadcast({
    type:"clip",url:state.clipUrl,name:state.clipName,
    start:state.clipStart,end:state.clipEnd
  });
  if(state.isHost){
    ROLE_NAMES.slice(0,state.players.length).forEach((r,i)=>{
      if(!state.roles[state.players[i].id])state.roles[state.players[i].id]=r;
    });
    renderRoles();
    broadcast({type:"roles",roles:state.roles});
  }
  updateMyRole();
}
function previewScene(){
  const v=$("#sceneVideo");
  if(!state.clipUrl)return;
  applyTrim();
  v.currentTime=state.clipStart;
  v.play();
  if(state.clipEnd){
    const stop=()=>{
      if(v.currentTime>=state.clipEnd){
        v.pause();
        v.removeEventListener("timeupdate",stop);
      }
    };
    v.addEventListener("timeupdate",stop);
  }
}
async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia)
    return alert("Microphone recording needs HTTPS and a supported browser.");
  if(!state.supabase)
    return alert("Cloud connection is unavailable. Check config.js.");
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    state.chunks=[];
    const mr=new MediaRecorder(stream);
    state.mediaRecorder=mr;
    mr.ondataavailable=e=>{if(e.data.size)state.chunks.push(e.data);};
    mr.onstop=async()=>{
      stream.getTracks().forEach(t=>t.stop());
      state.myBlob=new Blob(state.chunks,{type:mr.mimeType||"audio/webm"});
      const url=URL.createObjectURL(state.myBlob);
      $("#myPreview").src=url;
      $("#myPreview").classList.remove("hidden");
      const role=state.roles[state.playerId]||"Player";
      try{
        const ext=state.myBlob.type.includes("mp4")?"m4a":state.myBlob.type.includes("ogg")?"ogg":"webm";
        const path=`${state.room}/${state.playerId}-${Date.now()}.${ext}`;
        const {error:uploadError}=await state.supabase.storage.from("dub-audio")
          .upload(path,state.myBlob,{
            contentType:state.myBlob.type||"audio/webm",upsert:true
          });
        if(uploadError)throw uploadError;
        const {data:publicData}=state.supabase.storage.from("dub-audio").getPublicUrl(path);
        const rec={
          room_code:state.room,
          player_id:state.playerId,
          player_name:state.displayName,
          display_name:state.displayName,
          role,
          audio_url:publicData.publicUrl,
          object_path:path
        };
        const {error:saveError}=await state.supabase.from("dub_recordings")
          .upsert(rec,{onConflict:"room_code,player_id"});
        if(saveError)throw saveError;
        state.recordings[state.playerId]={
          name:state.displayName,url:publicData.publicUrl,role
        };
        broadcast({
          type:"recording",playerId:state.playerId,
          name:state.displayName,role,url:publicData.publicUrl
        });
        $("#roundStatus").textContent="Recording uploaded and shared";
        updateRound();
      }catch(err){
        console.error(err);
        state.recordings[state.playerId]={name:state.displayName,url,role,blob:state.myBlob};
        $("#roundStatus").textContent="Upload failed — recording is only on this device";
        alert("Recording upload failed: "+err.message);
        updateRound();
      }
    };
    mr.start();
    $("#recordBtn").textContent="■ Stop recording";
    $("#recordBtn").classList.add("recording");
    let seconds=0;
    $("#recordTimer").textContent="00:00";
    state.timer=setInterval(()=>{
      seconds++;
      $("#recordTimer").textContent=`${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
      if(seconds>=120)stopRecording();
    },1000);
    $("#recordBtn").onclick=stopRecording;
  }catch(e){
    alert("Microphone permission was blocked or unavailable: "+e.message);
  }
}
function stopRecording(){
  if(state.mediaRecorder?.state==="recording")state.mediaRecorder.stop();
  clearInterval(state.timer);
  $("#recordBtn").textContent="● Record";
  $("#recordBtn").classList.remove("recording");
  $("#recordBtn").onclick=startRecording;
}
function updateRound(){
  const n=Object.keys(state.recordings).length;
  $("#roundStatus").textContent=`${n} recording(s) ready`;
  $("#startPlayback").disabled=n===0;
}
async function playCombined(){
  if(!state.clipUrl)return;
  const v=$("#sceneVideo");
  applyTrim();
  v.currentTime=state.clipStart;
  v.play().catch(()=>{});
  const audios=Object.values(state.recordings).map(r=>{
    const a=new Audio(r.url);
    a.volume=1;
    return a;
  });
  audios.forEach(a=>a.play().catch(()=>{}));
  if(state.clipEnd){
    const stop=()=>{
      if(v.currentTime>=state.clipEnd){
        v.pause();
        v.removeEventListener("timeupdate",stop);
      }
    };
    v.addEventListener("timeupdate",stop);
  }
}
function openVoteUI(){
  const others=state.players.filter(p=>p.id!==state.playerId);
  if(!others.length)return alert("Invite at least one other player to vote.");
  $("#voteChoices").innerHTML=others.map(p=>
    `<label class="vote-option"><input type="radio" name="vote" value="${p.id}"> ${escapeHtml(p.name)}</label>`
  ).join("");
  $("#voteArea").classList.remove("hidden");
}
async function submitVote(){
  const selected=$('input[name="vote"]:checked');
  if(!selected)return alert("Choose a player first.");
  const {error}=await state.supabase.from("dub_votes").upsert({
    room_code:state.room,
    voter_id:state.playerId,
    target_id:selected.value,
    target_player_id:selected.value
  },{onConflict:"room_code,voter_id"});
  if(error)return alert("Vote could not be saved: "+error.message);
  state.votes[state.playerId]=selected.value;
  broadcast({type:"vote",playerId:state.playerId,target:selected.value});
  $("#voteArea").classList.add("hidden");
  renderResults();
}
function renderResults(){
  const tally={};
  Object.values(state.votes).forEach(id=>tally[id]=(tally[id]||0)+1);
  if(!Object.keys(tally).length)return;
  const sorted=Object.entries(tally).sort((a,b)=>b[1]-a[1]);
  $("#results").classList.remove("hidden");
  $("#results").innerHTML="<h3>🏆 Current votes</h3>"+
    sorted.map(([id,n])=>{
      const p=state.players.find(x=>x.id===id);
      return `<p>${escapeHtml(p?.name||"Player")} — ${n} vote(s)</p>`;
    }).join("");
}
function updateTab(tab){
  $$(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
  $$(".tab-content").forEach(c=>c.classList.add("hidden"));
  const panel=$("#tab-"+tab);
  if(panel)panel.classList.remove("hidden");
}
function bind(selector,eventName,handler){
  const el=$(selector);
  if(!el){
    console.error("DubTogether: missing element",selector);
    return;
  }
  el.addEventListener(eventName,async event=>{
    try{
      await handler(event);
    }catch(error){
      console.error("DubTogether action failed:",selector,error);
      setStatus("Action failed");
      alert("Something went wrong: "+(error?.message||String(error)));
    }
  });
}
function startApp(){
  window.addEventListener("error",event=>{
    console.error("DubTogether script error:",event.error||event.message);
    const status=$("#connection");
    if(status)status.textContent="App error — refresh the page";
  });
  bind("#createRoom","click",createRoom);
  bind("#joinToggle","click",()=>$("#joinBox").classList.toggle("hidden"));
  bind("#joinRoom","click",joinRoom);
  bind("#copyCode","click",async()=>{
    if(!state.room)return alert("Create or join a room first.");
    try{
      await navigator.clipboard.writeText(state.room);
      $("#copyCode").textContent="Copied";
    }catch{
      alert("Room code: "+state.room);
    }
  });
  bind("#howBtn","click",()=>$("#howDialog").showModal());
  bind("#closeHow","click",()=>$("#howDialog").close());
  $$(".tab").forEach(b=>b.addEventListener("click",()=>updateTab(b.dataset.tab)));
  $$(".clip-card").forEach(b=>b.addEventListener("click",()=>setClip(b.dataset.sample,b.dataset.name)));
  bind("#useLink","click",()=>{
    const u=$("#videoUrl").value.trim();
    if(!/^https?:\/\//i.test(u))return alert("Enter a valid direct video URL.");
    setClip(u,"Online video");
  });
  bind("#uploadClip","click",()=>{
    const f=$("#videoFile").files[0];
    if(!f)return alert("Choose a video file.");
    if(f.size>50*1024*1024)return alert("This prototype limits local clips to 50 MB.");
    setClip(URL.createObjectURL(f),f.name,f);
  });
  bind("#saveClip","click",saveClip);
  bind("#previewScene","click",previewScene);
  bind("#recordBtn","click",startRecording);
  bind("#startPlayback","click",playCombined);
  bind("#openVoting","click",()=>{
    broadcast({type:"voting"});
    openVoteUI();
  });
  bind("#submitVote","click",submitVote);
  initSupabase();
  if(!state.supabase)setStatus("Cloud setup unavailable — check config.js");
}
if(document.readyState==="loading"){
  document.addEventListener("DOMContentLoaded",startApp,{once:true});
}else{
  startApp();
}
