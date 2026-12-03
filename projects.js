async function renderProjects(){
 const {data}=await db.from("projects").select("*").order("created_at",{ascending:false});
 el("projects").innerHTML=`<h2>Projects</h2><div class="card"><button class="primary" onclick="addProject()">+ Project</button></div><div class="card tablewrap"><table><tr><th>Name</th><th>Description</th><th>Active</th></tr>${(data||[]).map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.description)}</td><td>${p.active?"Yes":"No"}</td></tr>`).join("")}</table></div>`;
}
async function addProject(){const n=prompt("Project name");if(!n)return;const {error}=await db.from("projects").insert({name:n,organization_id:currentProfile.organization_id,created_by:currentUser.id});if(error)toast(error.message);else renderProjects()}
