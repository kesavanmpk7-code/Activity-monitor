async function renderAssign(){
 if(!currentProfile?.organization_id){
  el("assign").innerHTML=`<h2>Assign Work</h2><div class="card"><p class="muted">Please create/select an organization in <b>Master Settings</b> first.</p></div>`;
  return;
 }
 const [us,types]=await Promise.all([usersForSelect(),activityTypesForSelect()]);
 el("assign").innerHTML=`<h2>Assign Work</h2>${activityForm("assign",`<div class="field"><label>Assigned To*</label><select id="f_assigned">${userOptions(us)}</select></div>`,activityTypeOptions(types),types.length>0)}`;
}

