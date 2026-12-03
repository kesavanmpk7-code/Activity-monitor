async function renderAssign(){
 const [us,ps,types]=await Promise.all([usersForSelect(),projectsForSelect(),activityTypesForSelect()]);
 el("assign").innerHTML=`<h2>Assign Work</h2>${activityForm(projectOptions(ps),"assign",`<div class="field"><label>Assigned To*</label><select id="f_assigned">${userOptions(us)}</select></div>`,activityTypeOptions(types))}`;
}
async function renderAssigned(){
 const {data,error}=await db.from("activities").select("*").eq("assigned_to",currentUser.id).order("target_completion");
 if(error){el("assigned").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 el("assigned").innerHTML=`<h2>Assigned to Me</h2>${activityTable(data||[])}<div id="assignedDetail"></div>`;
}
async function renderByMe(){
 const {data,error}=await db.from("activities").select("*").eq("assigned_by",currentUser.id).order("created_at",{ascending:false});
 if(error){el("byme").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 el("byme").innerHTML=`<h2>Assigned by Me</h2>${activityTable(data||[])}`;
}
