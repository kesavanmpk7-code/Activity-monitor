async function renderGantt(){
 const {data}=await db.from("activities").select("activity_id,title,planned_start,target_completion,progress").order("planned_start");
 el("gantt").innerHTML=`<h2>Gantt / Roadmap</h2><div class="card tablewrap"><table><tr><th>ID</th><th>Activity</th><th>Start</th><th>Target</th><th>Progress</th></tr>${(data||[]).map(x=>`<tr><td>${esc(x.activity_id)}</td><td>${esc(x.title)}</td><td>${fmtDate(x.planned_start)}</td><td>${fmtDate(x.target_completion)}</td><td>${x.progress||0}%</td></tr>`).join("")}</table></div>`;
}
