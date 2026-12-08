/* STANDARD PLANNER - ENHANCED DASHBOARD */
(function () {
  "use strict";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isDone = a => { const s=String(a.status||"").toLowerCase(); return s.includes("completed") || s.includes("closed") || Number(a.progress||0)>=100; };
  const dateOnly = v => v ? new Date(v.getFullYear(),v.getMonth(),v.getDate()) : null;
  const dayText = v => v ? new Date(v).toLocaleDateString("en-GB") : "—";
  function hostNode(){ let n=document.getElementById("dashboard"); if(!n){const m=document.querySelector("main.content")||document.getElementById("appView"); if(!m)return null; n=document.createElement("section");n.id="dashboard";n.className="page";m.appendChild(n);}return n; }
  window.setDashboardWindow = function(days){ window._dashboardDays=Number(days)||7; renderDashboardActivityWindow(); };
  function renderDashboardActivityWindow(){
    const box=document.getElementById("dbWindowList"); if(!box)return;
    const rows=window._dashboardRows||[]; const days=window._dashboardDays||7; const today=dateOnly(new Date()); const end=new Date(today);end.setDate(end.getDate()+days);
    const upcoming=rows.filter(a=>{if(!a.target_completion||isDone(a))return false;const d=dateOnly(new Date(a.target_completion));return d>=today&&d<end;}).sort((a,b)=>new Date(a.target_completion)-new Date(b.target_completion));
    box.innerHTML=`<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;"><h3 style="margin:0">Upcoming ${days}-day Activities</h3><div class="row"><button onclick="setDashboardWindow(7)" class="${days===7?'primary':''}">7 Days</button><button onclick="setDashboardWindow(14)" class="${days===14?'primary':''}">14 Days</button><button onclick="setDashboardWindow(28)" class="${days===28?'primary':''}">28 Days</button></div></div>
    <div class="tablewrap"><table><thead><tr><th>Activity</th><th>Department</th><th>Status</th><th>Progress</th><th>Target</th></tr></thead><tbody>${upcoming.map(a=>`<tr><td>${esc(a.title||'Untitled')}</td><td>${esc(a.department||'—')}</td><td>${esc(a.status||'Not Started')}</td><td><div class="db-progress"><span style="width:${Math.max(0,Math.min(100,Number(a.progress)||0))}%"></span></div>${Math.max(0,Math.min(100,Number(a.progress)||0))}%</td><td>${dayText(a.target_completion)}</td></tr>`).join('')||`<tr><td colspan="5">No pending activities due in the next ${days} days.</td></tr>`}</tbody></table></div>`;
  }
  window.renderDashboard = async function(){
    const host=hostNode();if(!host)return;host.classList.remove('hidden');
    if(!window.db||!window.currentUser||!window.currentProfile?.organization_id){host.innerHTML='<div class="card">Session or database is not ready. Please sign in again.</div>';return;}
    host.innerHTML='<div class="card">Loading dashboard…</div>';
    try{
      let q=db.from('activities').select('*').eq('organization_id',currentProfile.organization_id).order('created_at',{ascending:false});
      const role=String(currentProfile.role||'').toLowerCase();
      const [{data,error},{data:people}]=await Promise.all([q,db.from('profiles').select('id,full_name,login_id').eq('organization_id',currentProfile.organization_id)]);if(error)throw error;
      const fetched=data||[];const rows=['master','organization_admin','manager'].includes(role)?fetched:fetched.filter(a=>typeof activityVisibleToCurrentUser!=="function"||activityVisibleToCurrentUser(a));window._dashboardRows=rows;window._dashboardDays=window._dashboardDays||7;
      const today=dateOnly(new Date());const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);
      const countDone=rows.filter(isDone).length;const todayDone=rows.filter(a=>isDone(a)&&(a.actual_completion||a.updated_at)&&dateOnly(new Date(a.actual_completion||a.updated_at)).getTime()===today.getTime());
      const overdue=rows.filter(a=>a.target_completion&&!isDone(a)&&dateOnly(new Date(a.target_completion))<today).length;
      const inProgress=rows.filter(a=>String(a.status||'').toLowerCase().includes('progress')).length;
      const notStarted=rows.filter(a=>String(a.status||'').toLowerCase().includes('not started')).length;
      const avg=rows.length?Math.round(rows.reduce((n,a)=>n+Math.max(0,Math.min(100,Number(a.progress)||0)),0)/rows.length):0;
      const statusGroups=[['Completed',countDone],['In Progress',inProgress],['Not Started',notStarted],['Overdue',overdue]];const max=Math.max(1,...statusGroups.map(x=>x[1]));
      window._ganttRows=rows;window._ganttUserMap={};(people||[]).forEach(p=>window._ganttUserMap[p.id]=p);
      host.innerHTML=`<div class="db-wrap"><div class="db-heading"><div><h2>Activity Dashboard</h2><div class="muted">Organization-wide progress and schedule overview</div></div><div class="row"><button class="primary" onclick="loadPage('calendar')">Open Calendar</button><button onclick="loadPage('reports')">Summary Reports</button></div></div>
      <div class="grid db-kpis"><div class="card"><div class="muted">Total Activities</div><div class="kpi">${rows.length}</div></div><div class="card"><div class="muted">Completed</div><div class="kpi" style="color:#15803d">${countDone}</div></div><div class="card"><div class="muted">In Progress</div><div class="kpi">${inProgress}</div></div><div class="card"><div class="muted">Overdue</div><div class="kpi" style="color:#dc2626">${overdue}</div></div><div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div><div class="db-progress"><span style="width:${avg}%"></span></div></div></div>
      <div class="grid db-visuals"><div class="card"><h3>Overall Status Distribution</h3>${statusGroups.map(([label,n])=>`<div class="db-bar-row"><span>${label}</span><div class="db-bar"><i style="width:${Math.round(n/max*100)}%"></i></div><b>${n}</b></div>`).join('')}</div><div class="card"><h3>Completion Overview</h3><div class="db-ring" style="--pct:${avg*3.6}deg"><div><strong>${avg}%</strong><small>Average progress</small></div></div><div class="muted" style="text-align:center">Based on ${rows.length} activities</div></div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><h3>Today’s Completed Activities (${todayDone.length})</h3><span class="badge badge-green">${today.toLocaleDateString('en-GB')}</span></div><div class="tablewrap"><table><thead><tr><th>Activity</th><th>Department</th><th>Completed By / Assigned To</th><th>Completed Date</th></tr></thead><tbody>${todayDone.map(a=>`<tr><td>${esc(a.title||'Untitled')}</td><td>${esc(a.department||'—')}</td><td>${esc((people||[]).find(p=>p.id===a.assigned_to)?.full_name||'—')}</td><td>${dayText(a.actual_completion)}</td></tr>`).join('')||'<tr><td colspan="4">No activities marked completed today.</td></tr>'}</tbody></table></div></div>
      <div class="card" id="dbWindowList"></div><div class="card"><div id="ganttContainer"></div></div>
      </div>`;
      renderDashboardActivityWindow();if(typeof renderGanttSection==='function'){window._ganttDays=28;renderGanttSection();}
    }catch(err){console.error('Dashboard load error:',err);host.innerHTML=`<div class="card">Unable to load dashboard: ${esc(err.message||err)}</div>`;}
  };
})();
