async function renderUsers(){
 const {data:org}=await db.from("organizations").select("id,name,login_name,default_user_organization_name").eq("id",currentProfile.organization_id).single();
 const {data,error}=await db.from("profiles").select("id,full_name,email,role,department,active,organization_id").eq("organization_id",currentProfile.organization_id).order("full_name");
 if(error){el("users").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 const admin=["master","organization_admin"].includes(currentProfile.role);
 el("users").innerHTML=`<h2>User Management</h2>
 <div class="card"><b>Organization:</b> ${esc(org?.name||"")}<br><b>Default organization name:</b> ${esc(org?.default_user_organization_name||"")}<p>Users belong to this organization automatically. The organization administrator can grant or remove organization administrator/manager access for existing users. Authentication accounts and password resets remain in Supabase Auth.</p></div>
 <div class="card tablewrap"><table><tr><th>Name</th><th>Email</th><th>Organization</th><th>Role</th><th>Department</th><th>Active</th>${admin?"<th>Admin Access</th>":""}</tr>${(data||[]).map(u=>`<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${esc(org?.name||"")}</td><td>${esc(u.role)}</td><td>${esc(u.department)}</td><td>${u.active?"Yes":"No"}</td>${admin?`<td>${u.id===currentUser.id?"Current user":`<select onchange="changeOrgRole('${u.id}',this.value)"><option value="employee" ${u.role==='employee'?'selected':''}>Employee</option><option value="manager" ${u.role==='manager'?'selected':''}>Manager</option><option value="organization_admin" ${u.role==='organization_admin'?'selected':''}>Organization Admin</option></select>`}</td>`:""}</tr>`).join("")}</table></div>`;
}
async function changeOrgRole(id,role){
 const {error}=await db.from("profiles").update({role}).eq("id",id).eq("organization_id",currentProfile.organization_id);
 if(error)toast(error.message); else {await logUserChange(id,"Role changed",role);toast("Role updated");renderUsers()}
}
async function logUserChange(id,action,value){
 // User changes are represented in activity history only when tied to an activity;
 // this placeholder keeps the UI action explicit without exposing privileged secrets.
}
