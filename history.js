async function renderHistory(){
 const [{data,error},{data:acts}]=await Promise.all([
  db.from("activity_history").select("*").order("changed_at",{ascending:false}).limit(300),
  db.from("activities").select("id,activity_id,title")
 ]);
 if(error){el("history").innerHTML=`<div class="card">${esc(error.message)}</div>`;return}
 const actMap=Object.fromEntries((acts||[]).map(a=>[a.id,`${a.activity_id} - ${a.title}`]));
 el("history").innerHTML=`<h2>Activity History / Audit Trail</h2><div class="card tablewrap"><table><thead><tr><th>Date/Time</th><th>Activity</th><th>Action</th><th>Old</th><th>New</th><th>Remarks</th></tr></thead><tbody>${(data||[]).map(x=>`<tr><td>${fmtDate(x.changed_at)}</td><td>${esc(actMap[x.activity_id]||x.activity_id)}</td><td>${esc(x.action)}</td><td>${esc(x.old_value)}</td><td>${esc(x.new_value)}</td><td>${esc(x.remarks)}</td></tr>`).join("")}</tbody></table></div>`;
}
