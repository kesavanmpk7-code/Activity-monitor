async function renderOwn(){
 el("own").innerHTML=`<h2>My Own Activities</h2><div class="card">
 <button class="primary" onclick="newOwnActivity()">+ New Activity</button>
 </div><div id="ownList"></div>`;
 const {data,error}=await db.from("activities").select("*").eq("created_by",currentUser.id).eq("assigned_to",currentUser.id).order("created_at",{ascending:false});
 if(error){el("ownList").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 el("ownList").innerHTML=activityTable(data||[]);
}
async function newOwnActivity(){
 const [ps,types]=await Promise.all([projectsForSelect(),activityTypesForSelect()]);
 el("own").innerHTML=`<h2>New Own Activity</h2>${activityForm(projectOptions(ps),"own","",activityTypeOptions(types))}`;
}
function activityForm(projectOpts,mode,usersHtml="",typeOpts=""){
 return `<div class="card"><div class="formgrid">
 <div class="field"><label>Activity Title*</label><input id="f_title"></div>
 <div class="field"><label>Activity Type*</label><select id="f_type">${typeOpts}</select></div>
 <div class="field"><label>Project</label><select id="f_project">${projectOpts}</select></div>
 <div class="field full"><label>Description</label><textarea id="f_desc"></textarea></div>
 <div class="field"><label>Department</label><input id="f_dept"></div>
 <div class="field"><label>Priority</label><select id="f_priority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
 <div class="field"><label>Planned Start</label><input id="f_start" type="datetime-local"></div>
 <div class="field"><label>Target Completion*</label><input id="f_target" type="datetime-local"></div>
 <div class="field"><label>Planned Hours</label><input id="f_hours" type="number" min="0" step=".25"></div>
 <div class="field"><label>Dependencies</label><input id="f_dep"></div>
 <div class="field full"><label>Instructions / Remarks</label><textarea id="f_rem"></textarea></div>
 ${usersHtml}</div><br><button class="primary" onclick="saveActivity('${mode}')">Save Activity</button></div>`;
}
async function saveActivity(mode){
 const title=el("f_title").value.trim(),target=el("f_target").value;
 if(!title||!target||!el("f_type").value){toast("Activity title, type and target completion are required");return}
 const assignedTo=mode==="assign"?el("f_assigned").value:currentUser.id;
 if(!assignedTo){toast("Please select an employee to assign");return}
 const {data,error}=await db.from("activities").insert({
  organization_id:currentProfile.organization_id,title,description:el("f_desc").value,activity_type:el("f_type").value,
  project_id:el("f_project").value||null,department:el("f_dept").value,created_by:currentUser.id,assigned_by:currentUser.id,
  assigned_to:assignedTo,planned_start:el("f_start").value||null,target_completion:target,
  priority:el("f_priority").value,planned_hours:Number(el("f_hours").value||0),
  dependencies:el("f_dep").value,instructions:el("f_rem").value,status:"Not Started"
 }).select().single();
 if(error){toast(error.message);return}
 await logHistory(data.id,"Created/Assigned","","",`Activity created by ${currentProfile.full_name}`);
 toast("Activity saved");loadPage(mode==="assign"?"assign":"own");
}
function activityTable(rows){
 return `<div class="card tablewrap"><table><thead><tr><th>ID</th><th>Title</th><th>Priority</th><th>Target</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.activity_id)}</td><td>${esc(r.title)}</td><td>${statusBadge(r.priority)}</td><td>${fmtDate(r.target_completion)}</td><td>${statusBadge(r.status)}</td><td><button onclick="openUpdate('${r.id}')">Progress</button> ${r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role)?`<button onclick="editActivity('${r.id}')">Edit</button><button onclick="deleteActivity('${r.id}')">Delete</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
}

async function editActivity(id){
 const {data:r,error}=await db.from("activities").select("*").eq("id",id).single(); if(error){toast(error.message);return}
 if(!(r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role))){toast("Only the assigner/creator or manager can edit this activity");return}
 const [ps,types,us]=await Promise.all([projectsForSelect(),activityTypesForSelect(),usersForSelect()]); document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden")); el("assigned").classList.remove("hidden");
 el("assignedDetail").innerHTML=`<div class="card"><h3>Edit ${esc(r.activity_id)}</h3><div class="formgrid"><div class="field"><label>Activity Title*</label><input id="e_title" value="${esc(r.title)}"></div><div class="field"><label>Activity Type*</label><select id="e_type">${activityTypeOptions(types,r.activity_type)}</select></div><div class="field"><label>Project</label><select id="e_project">${projectOptions(ps,r.project_id)}</select></div><div class="field"><label>Assigned To</label><select id="e_assigned">${userOptions(us,r.assigned_to)}</select></div><div class="field"><label>Department</label><input id="e_dept" value="${esc(r.department)}"></div><div class="field"><label>Priority</label><select id="e_priority">${["Critical","High","Medium","Low"].map(x=>`<option ${x===r.priority?"selected":""}>${x}</option>`).join("")}</select></div><div class="field"><label>Planned Start</label><input id="e_start" type="datetime-local" value="${r.planned_start?new Date(r.planned_start).toISOString().slice(0,16):""}"></div><div class="field"><label>Target Completion*</label><input id="e_target" type="datetime-local" value="${r.target_completion?new Date(r.target_completion).toISOString().slice(0,16):""}"></div><div class="field full"><label>Description</label><textarea id="e_desc">${esc(r.description)}</textarea></div><div class="field full"><label>Instructions</label><textarea id="e_instr">${esc(r.instructions)}</textarea></div></div><br><button class="primary" onclick="saveActivityEdit('${id}')">Save Changes</button> <button onclick="loadPage('byme')">Cancel</button></div>`;
}
async function saveActivityEdit(id){ const patch={title:el("e_title").value.trim(),activity_type:el("e_type").value,project_id:el("e_project").value||null,assigned_to:el("e_assigned").value,department:el("e_dept").value,priority:el("e_priority").value,planned_start:el("e_start").value||null,target_completion:el("e_target").value,description:el("e_desc").value,instructions:el("e_instr").value}; if(!patch.title||!patch.activity_type||!patch.target_completion||!patch.assigned_to){toast("Title, type, assigned user and target completion are required");return} const {error}=await db.from("activities").update(patch).eq("id",id); if(error){toast(error.message);return} await logHistory(id,"Activity Edited","","",`Edited by ${currentProfile.full_name}`); toast("Activity updated"); loadPage("byme"); }
async function deleteActivity(id){ const {data:r,error}=await db.from("activities").select("id,activity_id,title,assigned_by,created_by").eq("id",id).single(); if(error){toast(error.message);return} if(!(r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role))){toast("Only the assigner/creator or manager can delete this activity");return} if(!confirm(`Delete ${r.activity_id} - ${r.title}? This cannot be undone.`)) return; const {error:delErr}=await db.from("activities").delete().eq("id",id); if(delErr){toast(delErr.message);return} toast("Activity deleted"); loadPage("byme"); }
