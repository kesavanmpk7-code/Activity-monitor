async function renderDashboard(){
 const {data:a}=await db.from("activities").select("id,status,target_completion,assigned_to,created_by");
 const {data:c}=await db.from("activity_clarifications").select("id,status,raised_by,assignee_id");
 const arr=a||[], now=new Date();
 const mine=arr.filter(x=>x.created_by===currentUser.id).length;
 const assigned=arr.filter(x=>x.assigned_to===currentUser.id).length;
 const byme=arr.filter(x=>x.created_by===currentUser.id&&x.assigned_to!==currentUser.id).length;
 const overdue=arr.filter(x=>x.target_completion&&new Date(x.target_completion)<now&&!["Completed – Awaiting Review","Closed/Approved"].includes(x.status)).length;
 const pendingClar=(c||[]).filter(x=>x.status==="Open"&&x.assignee_id===currentUser.id).length;
 el("dashboard").innerHTML=`<h2>Dashboard</h2>
 <div class="grid">
 <div class="card"><div class="muted">My Own Activities</div><div class="kpi">${mine}</div></div>
 <div class="card"><div class="muted">Assigned to Me</div><div class="kpi">${assigned}</div></div>
 <div class="card"><div class="muted">Assigned by Me</div><div class="kpi">${byme}</div></div>
 <div class="card"><div class="muted">Overdue</div><div class="kpi danger">${overdue}</div></div>
 <div class="card"><div class="muted">Pending Clarification</div><div class="kpi warning">${pendingClar}</div></div>
 </div>
 <div class="card"><h3>Quick Actions</h3><div class="row">
 <button class="primary" onclick="loadPage('assign')">Assign Work</button>
 <button class="primary" onclick="loadPage('assigned')">Assigned to Me</button>
 <button class="primary" onclick="loadPage('clarifications')">Clarifications</button>
 </div></div>`;
 await renderActivityTypeSummary("dashboard");
}

async function renderActivityTypeSummary(containerId="dashboard"){const {data,error}=await db.from("activities").select("activity_type,status,progress");if(error){toast(error.message);return}const map={};(data||[]).forEach(a=>{const t=a.activity_type||"Unspecified";if(!map[t])map[t]={total:0,sum:0,status:{}};map[t].total++;map[t].sum+=Number(a.progress||0);map[t].status[a.status]=(map[t].status[a.status]||0)+1});const rows=Object.entries(map).map(([t,v])=>`<tr><td>${esc(t)}</td><td>${v.total}</td><td>${Math.round(v.sum/v.total)}%</td><td>${Object.entries(v.status).map(([st,n])=>`${esc(st)}: ${n}`).join("<br>")}</td></tr>`).join("");el(containerId).insertAdjacentHTML("beforeend",`<div class="card tablewrap"><h3>Activity Type Summary</h3><table><tr><th>Activity Type</th><th>Total</th><th>Average Progress</th><th>Status</th></tr>${rows||'<tr><td colspan="4">No activities</td></tr>'}</table></div>`)}
