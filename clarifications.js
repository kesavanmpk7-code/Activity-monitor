async function renderClarifications(){
 const {data:acts}=await db.from("activities").select("id,activity_id,title,assigned_by,assigned_to,status");
 const map=Object.fromEntries((acts||[]).map(a=>[a.id,a]));
 const {data:cs,error}=await db.from("activity_clarifications").select("*").or(`raised_by.eq.${currentUser.id},assignee_id.eq.${currentUser.id}`).order("created_at",{ascending:false});
 if(error){el("clarifications").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 el("clarifications").innerHTML=`<h2>Clarifications</h2>
 <div class="card"><p class="muted">Assigned tasks can raise clarification requests. The assigner responds and the full conversation remains in the audit trail.</p></div>
 ${ (cs||[]).map(c=>clarCard(c,map[c.activity_id])).join("") || `<div class="card">No clarification records.</div>`}`;
}
function clarCard(c,a){
 if(!a)return "";
 const isAssignee=c.assignee_id===currentUser.id;
 return `<div class="card"><h3>${esc(a.activity_id)} - ${esc(a.title)}</h3>
 <div class="question"><b>Question</b><br>${esc(c.question)}<br><span class="small">${fmtDate(c.created_at)} by ${esc(c.raised_by_name||"Employee")}</span></div>
 ${c.response?`<div class="answer"><b>Response</b><br>${esc(c.response)}<br><span class="small">${fmtDate(c.responded_at)} by ${esc(c.responded_by_name||"Assigner")}</span></div>`:""}
 <p>Status: ${statusBadge(c.status)}</p>
 ${c.status==="Open" && !isAssignee ? `<div class="field"><textarea id="resp_${c.id}" placeholder="Enter response"></textarea></div><button class="primary" onclick="respondClarification('${c.id}')">Respond</button>`:""}
 ${isAssignee && c.status==="Open"?`<button onclick="closeClarification('${c.id}')">Close after response</button>`:""}
 </div>`;
}
async function raiseClarification(activityId){
 const q=prompt("Enter clarification question:");
 if(!q)return;
 const {data:a}=await db.from("activities").select("assigned_by,assigned_to").eq("id",activityId).single();
 if(!a){toast("Activity not found");return}
 const {data,error}=await db.from("activity_clarifications").insert({
  organization_id:currentProfile.organization_id,
  activity_id:activityId,
  raised_by:currentUser.id,
  assignee_id:a.assigned_by,
  question:q,
  status:"Open"
 }).select().single();
 if(error){toast(error.message);return}
 await logHistory(activityId,"Clarification Raised","",q,"Employee requested clarification");
 toast("Clarification sent to assigner");loadPage("clarifications");
}
async function respondClarification(id){
 const response=el("resp_"+id).value.trim();if(!response)return;
 const {data:c}=await db.from("activity_clarifications").select("activity_id").eq("id",id).single();
 const {error}=await db.from("activity_clarifications").update({response,responded_by:currentUser.id,responded_at:new Date().toISOString(),status:"Responded"}).eq("id",id);
 if(error){toast(error.message);return}
 await logHistory(c.activity_id,"Clarification Responded","",response,"Assigner responded to clarification");
 toast("Response saved");loadPage("clarifications");
}
async function closeClarification(id){
 const {data:c}=await db.from("activity_clarifications").select("activity_id").eq("id",id).single();
 const {error}=await db.from("activity_clarifications").update({status:"Closed"}).eq("id",id);
 if(error){toast(error.message);return}
 await logHistory(c.activity_id,"Clarification Closed","","","Clarification closed");
 toast("Clarification closed");loadPage("clarifications");
}
