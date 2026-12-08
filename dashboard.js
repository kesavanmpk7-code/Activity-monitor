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

  window.showTodayAgendaPopup = async function(){
    const profile=window.currentProfile, user=window.currentUser;
    if(!window.db||!profile?.organization_id||!user?.id)return;
    const now=new Date(), key=`${user.id}:${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    if(sessionStorage.getItem('sp_today_agenda_seen')===key)return;
    const dateKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    try{
      const [{data:targets,error:targetError},{data:notes,error:noteError}]=await Promise.all([
        db.from('activities').select('id,title,department,status,target_completion,assigned_to').eq('organization_id',profile.organization_id).gte('target_completion',dateKey).lt('target_completion',(()=>{const n=new Date(now);n.setDate(n.getDate()+1);return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;})()),
        db.from('calendar_notes').select('id,title,note,note_date').eq('organization_id',profile.organization_id).eq('note_date',dateKey)
      ]);
      if(targetError)throw targetError;if(noteError)throw noteError;
      const due=targets||[];const reminders=notes||[];
      sessionStorage.setItem('sp_today_agenda_seen',key);
      
      const old=document.getElementById('todayAgendaModal');if(old)old.remove();
      const modal=document.createElement('div');modal.id='todayAgendaModal';modal.style.cssText='position:fixed;inset:0;background:#0f172a99;z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML=`<div style="background:var(--card,#fff);color:var(--text,#0f172a);width:min(620px,100%);max-height:85vh;overflow:auto;border-radius:14px;padding:22px;box-shadow:0 20px 60px #0004"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><h2 style="margin:0">📌 Today’s Targets & Reminders</h2><div class="muted">${now.toLocaleDateString('en-GB',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})}</div></div><button type="button" onclick="document.getElementById('todayAgendaModal')?.remove()" aria-label="Close" style="font-size:22px;border:0;background:transparent;cursor:pointer">×</button></div>
      <h3 style="margin:18px 0 8px">🎯 Activities with target date today (${due.length})</h3>${due.map(a=>`<div style="padding:10px;border:1px solid #f5c2c7;background:#fff5f5;border-radius:8px;margin:6px 0"><strong>${esc(a.title||'Untitled activity')}</strong><div class="muted">${esc(a.department||'No department')} · ${esc(a.status||'Not Started')}</div></div>`).join('')||'<p class="muted">No pending activities have a target date today.</p>'}
      <h3 style="margin:18px 0 8px">🔔 Today’s Reminders (${reminders.length})</h3>${reminders.map(n=>`<div style="padding:10px;border:1px solid #fcd34d;background:#fffbeb;border-radius:8px;margin:6px 0"><strong>${esc(n.title)}</strong><div>${esc(n.note||'')}</div></div>`).join('')||'<p class="muted">No reminders scheduled for today.</p>'}
      <div style="display:flex;justify-content:flex-end;margin-top:18px"><button class="primary" type="button" onclick="document.getElementById('todayAgendaModal')?.remove()">Got it</button></div></div>`;
      modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});document.body.appendChild(modal);
    }catch(err){console.warn('Today agenda popup could not load:',err.message||err);}
  };

  window.renderDashboard = async function(){
    const host=hostNode();if(!host)return;host.classList.remove('hidden');
    if(!window.db||!window.currentUser||!window.currentProfile?.organization_id){host.innerHTML='<div class="card">Session or database is not ready. Please sign in again.</div>';return;}
    host.innerHTML='<div class="card">Loading dashboard…</div>';
    try{
      let q=db.from('activities').select('*').eq('organization_id',currentProfile.organization_id).order('created_at',{ascending:false});
      const role=String(currentProfile.role||'').toLowerCase();
      const [{data,error},{data:people},{data:holidayRows,error:holidayError}]=await Promise.all([q,db.from('profiles').select('id,full_name,login_id').eq('organization_id',currentProfile.organization_id),db.from('calendar_holidays').select('holiday_date,start_date,end_date,name,type').eq('organization_id',currentProfile.organization_id)]);if(error)throw error;if(holidayError)throw holidayError;
      const fetched=data||[];const rows=['master','organization_admin','manager'].includes(role)?fetched:fetched.filter(a=>typeof activityVisibleToCurrentUser!=="function"||activityVisibleToCurrentUser(a));window._dashboardRows=rows;window._dashboardDays=window._dashboardDays||7;
      const today=dateOnly(new Date());const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);
      const countDone=rows.filter(isDone).length;const todayDone=rows.filter(a=>isDone(a)&&(a.actual_completion||a.updated_at)&&dateOnly(new Date(a.actual_completion||a.updated_at)).getTime()===today.getTime());
      const overdue=rows.filter(a=>a.target_completion&&!isDone(a)&&dateOnly(new Date(a.target_completion))<today).length;
      const inProgress=rows.filter(a=>String(a.status||'').toLowerCase().includes('progress')).length;
      const notStarted=rows.filter(a=>String(a.status||'').toLowerCase().includes('not started')).length;
      const avg=rows.length?Math.round(rows.reduce((n,a)=>n+Math.max(0,Math.min(100,Number(a.progress)||0)),0)/rows.length):0;
      const statusGroups=[['Completed',countDone],['In Progress',inProgress],['Not Started',notStarted],['Overdue',overdue]];const max=Math.max(1,...statusGroups.map(x=>x[1]));
      window._ganttRows=rows;
      window._ganttUserMap={};
      (people||[]).forEach(p=>window._ganttUserMap[p.id]=p);

      // Use the same administrator-entered holiday records as Calendar.
      // Keep the holiday type so Public and Company holidays can have different colours.
      window._ganttHolidayMap={};
      (holidayRows||[]).forEach(h=>{
        const start=h.start_date||h.holiday_date;
        const end=h.end_date||h.holiday_date;
        if(!start||!end)return;
        const d=new Date(`${start}T00:00:00`);
        const last=new Date(`${end}T00:00:00`);
        while(d<=last){
          const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
          window._ganttHolidayMap[key]={name:h.name||'Holiday',type:h.type||'Company Holiday'};
          d.setDate(d.getDate()+1);
        }
      });
      host.innerHTML=`<div class="db-wrap"><div class="db-heading"><div><h2>Activity Dashboard</h2><div class="muted">Organization-wide progress and schedule overview</div></div><div class="row"><button class="primary" onclick="loadPage('calendar')">Open Calendar</button><button onclick="loadPage('reports')">Summary Reports</button></div></div>
      <div class="grid db-kpis"><div class="card"><div class="muted">Total Activities</div><div class="kpi">${rows.length}</div></div><div class="card"><div class="muted">Completed</div><div class="kpi" style="color:#15803d">${countDone}</div></div><div class="card"><div class="muted">In Progress</div><div class="kpi">${inProgress}</div></div><div class="card"><div class="muted">Overdue</div><div class="kpi" style="color:#dc2626">${overdue}</div></div><div class="card"><div class="muted">Average Progress</div><div class="kpi">${avg}%</div><div class="db-progress"><span style="width:${avg}%"></span></div></div></div>
      <div class="grid db-visuals"><div class="card"><h3>Overall Status Distribution</h3>${statusGroups.map(([label,n])=>`<div class="db-bar-row"><span>${label}</span><div class="db-bar"><i style="width:${Math.round(n/max*100)}%"></i></div><b>${n}</b></div>`).join('')}</div><div class="card"><h3>Completion Overview</h3><div class="db-ring" style="--pct:${avg*3.6}deg"><div><strong>${avg}%</strong><small>Average progress</small></div></div><div class="muted" style="text-align:center">Based on ${rows.length} activities</div></div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><h3>Today’s Completed Activities (${todayDone.length})</h3><span class="badge badge-green">${today.toLocaleDateString('en-GB')}</span></div><div class="tablewrap"><table><thead><tr><th>Activity</th><th>Department</th><th>Completed By / Assigned To</th><th>Completed Date</th></tr></thead><tbody>${todayDone.map(a=>`<tr><td>${esc(a.title||'Untitled')}</td><td>${esc(a.department||'—')}</td><td>${esc((people||[]).find(p=>p.id===a.assigned_to)?.full_name||'—')}</td><td>${dayText(a.actual_completion)}</td></tr>`).join('')||'<tr><td colspan="4">No activities marked completed today.</td></tr>'}</tbody></table></div></div>
      <div class="card" id="dbWindowList"></div><div class="card"><div id="ganttContainer"></div></div>
      </div>`;
      renderDashboardActivityWindow();if(typeof renderGanttSection==='function'){window._ganttDays=28;renderGanttSection();}window.showTodayAgendaPopup?.();
    }catch(err){console.error('Dashboard load error:',err);host.innerHTML=`<div class="card">Unable to load dashboard: ${esc(err.message||err)}</div>`;}
  };
})();
