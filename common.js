window.db=null;window.currentUser=null;window.currentProfile=null;
function el(id){return document.getElementById(id)}
function esc(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]))}
function toast(msg){const t=el("toast");t.textContent=msg;t.style.display="block";setTimeout(()=>t.style.display="none",3000)}
function fmtDate(v){return v?new Date(v).toLocaleString():""}
function fmtShortDate(v){return v?new Date(v).toLocaleDateString():"-"}

function statusBadge(s){
 const val=String(s||"");
 const map={
  "Not Started":{cls:"badge-red",icon:"🔴"},
  "Acknowledged":{cls:"badge-blue",icon:"👀"},
  "In Progress":{cls:"badge-yellow",icon:"🟡"},
  "On Hold":{cls:"badge-orange",icon:"⏸️"},
  "Completed – Awaiting Review":{cls:"badge-blue",icon:"🔵"},
  "Closed/Approved":{cls:"badge-green",icon:"🟢"},
  "Critical":{cls:"badge-red",icon:"🚨"},
  "High":{cls:"badge-orange",icon:"🔥"},
  "Medium":{cls:"badge-yellow",icon:"⚡"},
  "Low":{cls:"badge-green",icon:"🌱"},
  "Open":{cls:"badge-yellow",icon:"🟡"},
  "Responded":{cls:"badge-blue",icon:"💬"},
  "Closed":{cls:"badge-green",icon:"✅"}
 };
 const b=map[val]||{cls:"badge-gray",icon:"🏷️"};
 return `<span class="badge ${b.cls}">${b.icon} ${esc(val)}</span>`;
}

async function logHistory(activityId,action,oldValue="",newValue="",remarks=""){
 if(!activityId||!currentUser||!currentProfile?.organization_id)return;
 await db.from("activity_history").insert({activity_id:activityId,organization_id:currentProfile.organization_id,changed_by:currentUser.id,action,old_value:oldValue,new_value:newValue,remarks});
}
async function usersForSelect(){
 if(!currentProfile?.organization_id)return [];
 const {data,error}=await db.from("profiles").select("id,full_name,email,role,department,active").eq("organization_id",currentProfile.organization_id).eq("active",true).order("full_name");
 if(error)throw error; return data||[];
}
function userOptions(users,selected=""){return `<option value="">👤 Select employee</option>`+users.map(u=>`<option value="${u.id}" ${u.id===selected?"selected":""}>${esc(u.full_name||u.email)} (${esc(u.department||"")})</option>`).join("")}

async function activityTypesForSelect(){
 if(!currentProfile?.organization_id)return [];
 const {data,error}=await db.from("activity_types").select("id,name,description,active").eq("organization_id",currentProfile.organization_id).eq("active",true).order("name");
 if(error) throw error; return data||[];
}
function activityTypeOptions(types,selected=""){return `<option value="">📂 Select category</option>`+types.map(t=>`<option value="${esc(t.name)}" ${t.name===selected?"selected":""}>${esc(t.name)}</option>`).join("")}

