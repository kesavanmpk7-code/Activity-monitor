async function renderCalendar(){
 const {data}=await db.from("activities").select("activity_id,title,target_completion,status").order("target_completion");
 el("calendar").innerHTML=`<h2>Calendar</h2><div class="card"><table><tr><th>Target</th><th>ID</th><th>Activity</th><th>Status</th></tr>${(data||[]).map(x=>`<tr><td>${fmtDate(x.target_completion)}</td><td>${esc(x.activity_id)}</td><td>${esc(x.title)}</td><td>${statusBadge(x.status)}</td></tr>`).join("")}</table></div>`;
}
