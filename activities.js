async function renderOwn(){
 el("own").innerHTML=`<h2>My Own Activities</h2><div class="card">
 <button class="primary" onclick="newOwnActivity()">+ New Activity</button>
 </div><div id="ownList"></div>`;
 const {data,error}=await db.from("activities").select("*").eq("created_by",currentUser.id).eq("assigned_to",currentUser.id).order("created_at",{ascending:false});
 if(error){el("ownList").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 el("ownList").innerHTML=activityTable(data||[]);
}

async function newOwnActivity(){
 if(!currentProfile?.organization_id){
  toast("Please create/select an organization in Master Settings first");
  return;
 }
 const types=await activityTypesForSelect();
 el("own").innerHTML=`<h2>New Activity</h2>${activityForm("own","",activityTypeOptions(types),types.length>0)}`;
}

function activityForm(mode,usersHtml="",categoryOpts="",hasCategories=true){
 const categoryField = hasCategories
  ? `<select id="f_category">${categoryOpts}</select>`
  : `<input id="f_category" placeholder="Enter category (or add in Master Settings)">`;

 return `<div class="card"><div class="formgrid">
 <div class="field"><label>Category*</label>${categoryField}</div>
 <div class="field"><label>Department</label><input id="f_dept" placeholder="e.g. Production, Maintenance"></div>
 <div class="field full"><label>Observation / Activity*</label><textarea id="f_obs" placeholder="Enter observation or activity details"></textarea></div>
 <div class="field"><label>Target Date*</label><input id="f_target" type="date"></div>
 <div class="field"><label>Priority</label><select id="f_priority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
 ${usersHtml}</div><br><button class="primary" onclick="saveActivity('${mode}')">Save Activity</button></div>`;
}

async function saveActivity(mode){
 if(!currentProfile?.organization_id){
  toast("Please create/select an organization in Master Settings first");
  return;
 }
 const category=el("f_category").value.trim();
 const obs=el("f_obs").value.trim();
 const target=el("f_target").value;
 const dept=el("f_dept").value.trim();
 const priority=el("f_priority").value;

 if(!category||!obs||!target){
  toast("Category, Observation / Activity, and Target Date are required");
  return;
 }

 const assignedTo=mode==="assign"?el("f_assigned").value:currentUser.id;
 if(!assignedTo){toast("Please select an employee to assign");return}

 const {data,error}=await db.from("activities").insert({
  organization_id:currentProfile.organization_id,
  title:obs,
  description:obs,
  activity_type:category,
  department:dept,
  created_by:currentUser.id,
  assigned_by:currentUser.id,
  assigned_to:assignedTo,
  target_completion:new Date(target+"T23:59:00").toISOString(),
  priority:priority,
  status:"Not Started"
 }).select().single();

 if(error){toast(error.message);return}
 await logHistory(data.id,"Created/Assigned","","",`Activity created by ${currentProfile.full_name}`);
 toast("Activity saved");
 loadPage(mode==="assign"?"assign":"own");
}

function activityTable(rows){
 return `<div class="card tablewrap"><table><thead><tr><th>ID</th><th>Category</th><th>Observation / Activity</th><th>Department</th><th>Priority</th><th>Target Date</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.activity_id)}</td><td>${esc(r.activity_type)}</td><td>${esc(r.title)}</td><td>${esc(r.department||"-")}</td><td>${statusBadge(r.priority)}</td><td>${r.target_completion?new Date(r.target_completion).toLocaleDateString():""}</td><td>${statusBadge(r.status)}</td><td><button onclick="openUpdate('${r.id}')">Progress</button> ${r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role)?`<button onclick="editActivity('${r.id}')">Edit</button><button onclick="deleteActivity('${r.id}')">Delete</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
}

async function editActivity(id){
 const {data:r,error}=await db.from("activities").select("*").eq("id",id).single();
 if(error){toast(error.message);return}
 if(!(r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role))){
  toast("Only the assigner/creator or manager can edit this activity");return;
 }
 const [types,us]=await Promise.all([activityTypesForSelect(),usersForSelect()]);
 document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
 el("assigned").classList.remove("hidden");

 const categoryField = types.length>0
  ? `<select id="e_category">${activityTypeOptions(types,r.activity_type)}</select>`
  : `<input id="e_category" value="${esc(r.activity_type)}">`;

 el("assignedDetail").innerHTML=`<div class="card"><h3>Edit ${esc(r.activity_id)}</h3><div class="formgrid">
 <div class="field"><label>Category*</label>${categoryField}</div>
 <div class="field"><label>Department</label><input id="e_dept" value="${esc(r.department)}"></div>
 <div class="field full"><label>Observation / Activity*</label><textarea id="e_obs">${esc(r.title)}</textarea></div>
 <div class="field"><label>Target Date*</label><input id="e_target" type="date" value="${r.target_completion?new Date(r.target_completion).toISOString().slice(0,10):""}"></div>
 <div class="field"><label>Priority</label><select id="e_priority">${["Critical","High","Medium","Low"].map(x=>`<option ${x===r.priority?"selected":""}>${x}</option>`).join("")}</select></div>
 <div class="field"><label>Assigned To</label><select id="e_assigned">${userOptions(us,r.assigned_to)}</select></div>
 </div><br><button class="primary" onclick="saveActivityEdit('${id}')">Save Changes</button> <button onclick="loadPage('byme')">Cancel</button></div>`;
}

async function saveActivityEdit(id){
 const category=el("e_category").value.trim();
 const obs=el("e_obs").value.trim();
 const target=el("e_target").value;
 const patch={
  title:obs,
  description:obs,
  activity_type:category,
  department:el("e_dept").value.trim(),
  priority:el("e_priority").value,
  target_completion:target?new Date(target+"T23:59:00").toISOString():null,
  assigned_to:el("e_assigned").value
 };
 if(!patch.title||!patch.activity_type||!patch.target_completion||!patch.assigned_to){
  toast("Category, Observation / Activity, Target Date and Assigned To are required");return;
 }
 const {error}=await db.from("activities").update(patch).eq("id",id);
 if(error){toast(error.message);return}
 await logHistory(id,"Activity Edited","","",`Edited by ${currentProfile.full_name}`);
 toast("Activity updated");loadPage("byme");
}

async function deleteActivity(id){
 const {data:r,error}=await db.from("activities").select("id,activity_id,title,assigned_by,created_by").eq("id",id).single();
 if(error){toast(error.message);return}
 if(!(r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role))){
  toast("Only the assigner/creator or manager can delete this activity");return;
 }
 if(!confirm(`Delete ${r.activity_id} - ${r.title}? This cannot be undone.`))return;
 const {error:delErr}=await db.from("activities").delete().eq("id",id);
 if(delErr){toast(delErr.message);return}
 toast("Activity deleted");loadPage("byme");
}

