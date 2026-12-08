/* STANDARD PLANNER - DEPARTMENT SUMMARY REPORT (employee-wise reporting removed) */
window.__activitySummaryRows = [];
window.__activitySummaryFiltered = [];
const repEsc = v => String(v ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const repDate = v => { if (!v) return '—'; const d=new Date(v); return isNaN(d)?'—':d.toLocaleDateString('en-GB'); };
async function renderReports(){
 const host=el('reports'); if(!host)return; host.innerHTML='<div class="card">Loading department summary…</div>';
 const profile=window.currentProfile, role=String(profile?.role||'').toLowerCase();
 const {data,error}=await db.from('activities').select('*').eq('organization_id',profile.organization_id).order('target_completion',{ascending:true});
 if(error){host.innerHTML=`<div class="card">${repEsc(error.message)}</div>`;return;}
 const all=data||[]; window.__activitySummaryRows=['master','organization_admin','manager'].includes(role)?all:all.filter(r=>typeof activityVisibleToCurrentUser==='function'?activityVisibleToCurrentUser(r):(r.created_by===currentUser?.id||r.assigned_to===currentUser?.id||r.assigned_by===currentUser?.id));
 const depts=[...new Set(window.__activitySummaryRows.map(r=>(r.department||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 host.innerHTML=`<h2>Department Summary Report</h2><div class="card"><div class="formgrid">
 <div class="field"><label>Department</label><select id="sum_department" onchange="applyActivitySummaryFilters()"><option value="">All Departments</option>${depts.map(d=>`<option value="${repEsc(d)}">${repEsc(d)}</option>`).join('')}</select></div>
 <div class="field"><label>Date Range</label><select id="sum_range" onchange="setSummaryDateRange(this.value)"><option value="all">All Dates</option><option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option><option value="custom">Custom Range</option></select></div>
 <div class="field"><label>From Date</label><input id="sum_from" type="date" onchange="applyActivitySummaryFilters()"></div><div class="field"><label>To Date</label><input id="sum_to" type="date" onchange="applyActivitySummaryFilters()"></div>
 </div><div class="row" style="margin-top:10px;gap:8px"><button onclick="resetActivitySummaryFilters()">Clear Filters</button><button onclick="renderReports()">Refresh</button><button class="primary" onclick="exportFilteredSummaryExcel()">Export Excel</button></div></div><div id="activitySummaryResults"></div>`;
 applyActivitySummaryFilters();
}
function setSummaryDateRange(v){const now=new Date(), start=new Date(now); let from='',to=''; const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 if(v==='today')from=to=key(now); else if(v==='week'){start.setDate(now.getDate()-((now.getDay()+6)%7));from=key(start);to=key(now);} else if(v==='month'){start.setDate(1);from=key(start);to=key(now);} else if(v==='custom'){} else { }
 if(v!=='custom'){el('sum_from').value=from;el('sum_to').value=to;} applyActivitySummaryFilters(); }
function applyActivitySummaryFilters(){
 const dept=el('sum_department')?.value||'',from=el('sum_from')?.value||'',to=el('sum_to')?.value||'';
 const rows=(window.__activitySummaryRows||[]).filter(r=>{const d=String(r.department||'').trim();const date=String(r.target_completion||r.created_at||'').slice(0,10);return (!dept||d===dept)&&(!from||(date&&date>=from))&&(!to||(date&&date<=to));});
 window.__activitySummaryFiltered=rows;
 const done=r=>String(r.status||'').toLowerCase().includes('complete')||String(r.status||'').toLowerCase()==='closed'||Number(r.progress||0)>=100||!!r.actual_completion;
 const today=new Date();today.setHours(0,0,0,0); const overdue=r=>!done(r)&&r.target_completion&&new Date(r.target_completion)<today;
 const counts={Total:rows.length,Completed:rows.filter(done).length,'In Progress':rows.filter(r=>!done(r)&&!overdue(r)&&(Number(r.progress||0)>0||String(r.status||'').toLowerCase().includes('progress'))).length,'Not Started':rows.filter(r=>!done(r)&&!overdue(r)&&!(Number(r.progress||0)>0||String(r.status||'').toLowerCase().includes('progress'))).length,Overdue:rows.filter(overdue).length};
 const avg=rows.length?Math.round(rows.reduce((s,r)=>s+Math.max(0,Math.min(100,Number(r.progress)||0)),0)/rows.length):0;
 el('activitySummaryResults').innerHTML=`<div class="grid">${Object.entries(counts).map(([k,v])=>`<div class="card"><div class="muted">${k}</div><div class="kpi">${v}</div></div>`).join('')}<div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div></div></div>
 <div class="card tablewrap"><h3>${dept?repEsc(dept):'All Departments'} — Activity Summary</h3><table id="tblSummaryDetails"><thead><tr><th>Activity</th><th>Description</th><th>Department</th><th>Type</th><th>Status</th><th>Progress</th><th>Created Date</th><th>Target Date</th><th>Completed Date</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${repEsc(r.title||'—')}</td><td>${repEsc(r.description||'—')}</td><td>${repEsc(r.department||'—')}</td><td>${repEsc(r.activity_type||'—')}</td><td>${repEsc(r.status||'Not Started')}</td><td>${Math.max(0,Math.min(100,Number(r.progress)||0))}%</td><td>${repDate(r.created_at)}</td><td>${repDate(r.target_completion)}</td><td>${repDate(r.actual_completion)}</td></tr>`).join('')||'<tr><td colspan="9">No activities match this filter.</td></tr>'}</tbody></table></div>`;
}
function exportFilteredSummaryExcel(){const table=el('tblSummaryDetails');if(!table)return;const date=new Date().toISOString().slice(0,10);const html=`<html><head><meta charset="UTF-8"></head><body><h3>Department Summary ${date}</h3>${table.outerHTML}</body></html>`;const blob=new Blob(['\ufeff'+html],{type:'application/vnd.ms-excel;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`Department_Summary_${date}.xls`;a.click();URL.revokeObjectURL(url);}
function resetActivitySummaryFilters(){['sum_department','sum_range','sum_from','sum_to'].forEach(id=>{if(el(id))el(id).value='';});applyActivitySummaryFilters();}
