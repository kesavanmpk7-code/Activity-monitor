/* =========================================================
   STANDARD PLANNER — AUDITS MODULE
   Additive module. Uses the existing Supabase client/session.
   ========================================================= */
(function () {
  "use strict";

  const TYPES = ["Internal", "External", "Customer", "Certification"];
  const CERTS = ["ISO 9001 (ISO 9K)", "EOHS ( ISO 14K & 45K )", "IATF"];
  const STATUS = ["Planned", "In Progress", "Completed"];
  const OBS_STATUS = ["Open", "Completed"];
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  function getClient() {
    if (typeof db !== "undefined" && db && typeof db.from === "function") return db;
    return window.db || null;
  }
  const profile = () => (typeof currentProfile !== "undefined" && currentProfile) || window.currentProfile || null;
  const user = () => (typeof currentUser !== "undefined" && currentUser) || window.currentUser || null;
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const dateLabel = (v) => {
    if (!v) return "—";
    const d = new Date(`${String(v).slice(0,10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"2-digit"});
  };
  const state = { audits: [], observations: [], filterType: "All", filterMonth: "All", filterCustomer: "All", filterCertification: "All", filterDepartment: "All", search: "", editingId: null };

  function injectStyles() {
    if ($("auditsDynamicStyles")) return;
    const style = document.createElement("style");
    style.id = "auditsDynamicStyles";
    style.textContent = `
      #audits{--au-ink:#172554;--au-muted:#64748b;--au-line:#dbe5f1}
      .au-wrap{display:flex;flex-direction:column;gap:17px}
      .au-hero{position:relative;overflow:hidden;isolation:isolate;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:22px 24px;border:1px solid #9cc6f2;border-radius:18px;background:linear-gradient(115deg,#102e59,#1766a8 58%,#38a3a5);color:white;box-shadow:0 12px 25px #174c7a24}
      .au-hero:after{content:"";position:absolute;z-index:-1;width:250px;height:250px;right:15%;top:-175px;border-radius:50%;background:#ffffff18}
      .au-hero h2{color:#fff;margin:4px 0;font-size:clamp(1.4rem,2.5vw,1.9rem)}
      .au-hero p{color:#e0f2fe;font-size:13px}.au-eyebrow{font-size:10px;font-weight:800;letter-spacing:2px;color:#bae6fd}
      .au-hero-actions{display:flex;gap:8px;flex-wrap:wrap}.au-hero-actions button{border:1px solid #ffffff70;border-radius:10px;background:#ffffff20;color:#fff;font-weight:700;padding:9px 13px}.au-hero-actions button:hover{background:#ffffff38}
      .au-section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.au-section-head h3{margin:0;color:#172554}
      .au-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px}
      .au-kpi{position:relative;overflow:hidden;min-height:118px;padding:15px;border-radius:15px;border:1px solid #dbe5f1;background:linear-gradient(145deg,#fff,#f7fbff);box-shadow:0 5px 15px #0f172a0b;transition:.2s}
      .au-kpi:hover{transform:translateY(-3px);box-shadow:0 10px 22px #0f172a16}
      .au-kpi:after{content:"";position:absolute;width:85px;height:85px;right:-32px;bottom:-43px;border-radius:50%;background:#ffffffa8}
      .au-kpi-top{display:flex;justify-content:space-between;align-items:center;color:#64748b;font-size:11px;font-weight:800;letter-spacing:.6px}
      .au-kpi-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:#ffffffc9;font-size:20px}
      .au-kpi strong{display:block;margin-top:6px;font-size:30px;line-height:1.1;color:#172554}
      .au-kpi small{display:block;margin-top:6px;color:#64748b;font-size:11px}
      .au-kpi.blue{background:linear-gradient(145deg,#eff6ff,#dbeafe);border-color:#bfdbfe;border-top:4px solid #3b82f6}
      .au-kpi.teal{background:linear-gradient(145deg,#f0fdfa,#ccfbf1);border-color:#99f6e4;border-top:4px solid #14b8a6}
      .au-kpi.green{background:linear-gradient(145deg,#f0fdf4,#dcfce7);border-color:#bbf7d0;border-top:4px solid #22c55e}
      .au-kpi.amber{background:linear-gradient(145deg,#fffbeb,#fef3c7);border-color:#fde68a;border-top:4px solid #f59e0b}
      .au-kpi.red{background:linear-gradient(145deg,#fff1f2,#ffe4e6);border-color:#fecdd3;border-top:4px solid #f43f5e}
      .au-panel{background:#fff;border:1px solid #dbe5f1;border-radius:15px;padding:16px;box-shadow:0 4px 14px #0f172a08;min-width:0}
      .au-category-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:13px}
      .au-category{display:flex;align-items:center;gap:13px;text-align:left;width:100%;min-height:95px;padding:16px;border:1px solid #dbe5f1;border-radius:15px;background:linear-gradient(145deg,#fff,#f8fbff);box-shadow:0 4px 12px #0f172a08;transition:.18s}
      .au-category:hover{transform:translateY(-3px);border-color:#93c5fd;box-shadow:0 10px 20px #2563eb18;background:#eff6ff}
      .au-category-icon{width:48px;height:48px;flex:0 0 48px;display:grid;place-items:center;border-radius:14px;background:#dbeafe;font-size:25px}
      .au-category:nth-child(2) .au-category-icon{background:#ffedd5}.au-category:nth-child(3) .au-category-icon{background:#f3e8ff}.au-category:nth-child(4) .au-category-icon{background:#dcfce7}
      .au-category b{display:block;color:#172554;font-size:15px}.au-category small{color:#64748b;font-size:11px}
      .au-toolbar{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-wrap:wrap;margin:12px 0}
      .au-toolbar .au-filters{display:flex;gap:8px;flex-wrap:wrap;flex:1}
      .au-toolbar input,.au-toolbar select,.au-form input,.au-form select,.au-form textarea{border:1px solid #cbd5e1;border-radius:9px;padding:9px 11px;background:#fff;font:inherit;font-size:13px;min-width:0}
      .au-toolbar input{max-width:260px}.au-toolbar select{max-width:190px}
      .au-btn{border:1px solid #cbd5e1;border-radius:9px;background:#fff;padding:9px 12px;font-size:12px;font-weight:700;color:#334155;cursor:pointer}
      .au-btn:hover{background:#f1f5f9}.au-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}.au-btn.primary:hover{background:#1d4ed8}
      .au-btn.green{background:#ecfdf5;border-color:#a7f3d0;color:#047857}.au-btn.danger{background:#fff1f2;border-color:#fecdd3;color:#be123c}
      .au-table-wrap{overflow:auto;border:1px solid #dbe5f1;border-radius:12px}
      .au-table{width:100%;min-width:820px;border-collapse:separate;border-spacing:0;font-size:12px}
      .au-table th{background:linear-gradient(180deg,#eaf2ff,#dce9fb);color:#1e3a8a;text-align:left;padding:11px;border-bottom:1px solid #bfd2ee;white-space:nowrap}
      .au-table td{padding:10px 11px;border-bottom:1px solid #e8eef6;color:#334155;vertical-align:middle}
      .au-table tbody tr:nth-child(even) td{background:#f8fbff}.au-table tbody tr:hover td{background:#eff6ff}
      .au-table tbody tr:last-child td{border-bottom:0}
      .au-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:99px;font-size:10px;font-weight:800;white-space:nowrap}
      .au-chip.planned{background:#dbeafe;color:#1d4ed8}.au-chip.progress{background:#fef3c7;color:#92400e}.au-chip.completed{background:#dcfce7;color:#166534}
      .au-chip.open{background:#ffedd5;color:#c2410c}.au-chip.overdue{background:#fee2e2;color:#b91c1c}
      .au-chip.internal{background:#e0f2fe;color:#075985}.au-chip.external{background:#ffedd5;color:#9a3412}.au-chip.customer{background:#f3e8ff;color:#7e22ce}.au-chip.certification{background:#dcfce7;color:#166534}
      .au-bars{display:flex;flex-direction:column;gap:12px}.au-bar-row{display:grid;grid-template-columns:minmax(90px,145px) 1fr 35px;gap:9px;align-items:center;font-size:12px}
      .au-bar-track{height:12px;border-radius:99px;background:#e2e8f0;overflow:hidden}.au-bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#3b82f6,#14b8a6);transition:width .5s ease}
      .au-ring{width:142px;height:142px;margin:5px auto 10px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#14b8a6 var(--au-pct),#e2e8f0 0);filter:drop-shadow(0 5px 9px #0f766e1a)}
      .au-ring>div{width:105px;height:105px;border-radius:50%;background:#fff;border:1px solid #ccfbf1;display:flex;flex-direction:column;align-items:center;justify-content:center}
      .au-ring strong{font-size:27px;color:#0f766e}.au-ring small{font-size:10px;color:#64748b}
      .au-form{display:flex;flex-direction:column;gap:14px}.au-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .au-field{display:flex;flex-direction:column;gap:5px}.au-field.full{grid-column:1/-1}.au-field label{font-size:11px;font-weight:800;color:#475569}
      .au-form textarea{min-height:70px;resize:vertical}.au-observation{border:1px solid #dbe5f1;border-radius:12px;padding:13px;background:linear-gradient(145deg,#fff,#f8fbff);margin-bottom:9px}
      .au-observation-head{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:9px}
      .au-empty{padding:28px 15px;text-align:center;color:#64748b;border:1px dashed #cbd5e1;border-radius:12px;background:#f8fafc}
      .au-progress-line{height:9px;background:#e2e8f0;border-radius:99px;overflow:hidden}.au-progress-line span{display:block;height:100%;background:linear-gradient(90deg,#0d9488,#22c55e);border-radius:99px}
      .au-overdue-list{display:flex;flex-direction:column;gap:8px}.au-overdue-item{padding:10px 12px;border-radius:10px;border:1px solid #fecaca;background:#fff7f7;border-left:4px solid #ef4444}
      .au-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
      .au-review-card{border:1px solid #dbe5f1;border-radius:13px;padding:15px;background:linear-gradient(145deg,#fff,#f8fbff)}
      .au-review-card.audit{border-top:4px solid #16a34a}.au-review-card.obs{border-top:4px solid #0d9488}
      .au-review-card h4{margin:0 0 8px;color:#334155}.au-review-state{font-size:20px;font-weight:900;color:#166534}
      .au-history{display:flex;flex-direction:column;gap:9px;margin-top:10px}
      .au-history-item{border:1px solid #dbe5f1;border-left:4px solid #60a5fa;border-radius:10px;padding:10px 12px;background:#f8fbff}
      .au-history-item small{color:#64748b}.au-history-item p{margin:5px 0 0;color:#334155;font-size:12px;white-space:pre-wrap}
      .au-modal-backdrop{position:fixed;inset:0;background:#0f172a88;z-index:10000;display:flex;align-items:center;justify-content:center;padding:14px}
      .au-modal{width:min(900px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:17px;box-shadow:0 20px 60px #0004}
      .au-modal-head{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:15px 18px;background:linear-gradient(100deg,#eff6ff,#f0fdfa);border-bottom:1px solid #dbe5f1}
      .au-modal-head h3{margin:0;color:#172554}.au-modal-body{padding:18px}
      .au-modal-foot{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:14px 18px;border-top:1px solid #e2e8f0;background:#f8fafc}
      .au-hidden{display:none!important}
      @media(max-width:650px){.au-form-grid,.au-review-grid{grid-template-columns:1fr}.au-hero{padding:18px}.au-toolbar .au-filters{width:100%}.au-toolbar input,.au-toolbar select{max-width:none;flex:1}.au-modal-body{padding:12px}.au-kpi{min-height:105px}}
      @media(prefers-reduced-motion:reduce){.au-kpi,.au-category,.au-bar-fill{transition:none}}
    `;
    document.head.appendChild(style);
  }

  function categoryIcon(type) {
    return ({Internal:"🏭",External:"🌐",Customer:"🤝",Certification:"🏅"})[type] || "📋";
  }
  function statusChip(status) {
    const cls = status === "Completed" ? "completed" : status === "In Progress" ? "progress" : "planned";
    const icon = status === "Completed" ? "✅" : status === "In Progress" ? "🔄" : "🗓️";
    return `<span class="au-chip ${cls}">${icon} ${esc(status || "Planned")}</span>`;
  }
  function typeChip(type) {
    return `<span class="au-chip ${(String(type||"").toLowerCase())}">${categoryIcon(type)} ${esc(type)}</span>`;
  }
  function isOverdue(o) { return o.status !== "Completed" && o.target_date && o.target_date < todayKey(); }
  function observationsFor(auditId) { return state.observations.filter(o => o.audit_id === auditId); }
  function observationSummary(auditId) {
    const rows = observationsFor(auditId);
    const completed = rows.filter(o => o.status === "Completed").length;
    const open = rows.length - completed;
    return { total: rows.length, completed, open, status: !rows.length ? "Not Applicable" : open ? "Pending" : "Closed" };
  }
  function auditIsCompleted(audit) { return !!(audit && (audit.actual_completed_date || audit.audit_status === "Completed")); }
  function filteredAudits() {
    return state.audits.filter(a => {
      const typeOk = state.filterType === "All" || a.audit_type === state.filterType;
      const monthOk = state.filterMonth === "All" || String(a.audit_date||"").slice(0,7) === state.filterMonth;
      const customerOk = state.filterCustomer === "All" || (a.customer_name || "") === state.filterCustomer;
      const certificationOk = state.filterCertification === "All" || (a.certification || "") === state.filterCertification;
      const departmentOk = state.filterDepartment === "All" || observationsFor(a.id).some(o => (o.responsible_department || "") === state.filterDepartment);
      const q = state.search.toLowerCase();
      const searchOk = !q || [a.audit_title,a.customer_name,a.certification,a.audit_type].some(x => String(x||"").toLowerCase().includes(q));
      return typeOk && monthOk && customerOk && certificationOk && departmentOk && searchOk;
    });
  }
  async function loadData() {
    const client = getClient(), orgId = profile()?.organization_id;
    if (!client || !orgId) throw new Error("Session or database is not ready. Please sign in again.");
    const [a,o] = await Promise.all([
      client.from("audits").select("*").eq("organization_id",orgId).order("audit_date",{ascending:false}),
      client.from("audit_observations").select("*").eq("organization_id",orgId).order("target_date",{ascending:true})
    ]);
    if (a.error) throw a.error;
    if (o.error) throw o.error;
    state.audits = a.data || [];
    state.observations = o.data || [];
  }

  function renderDashboard() {
    const audits = filteredAudits();
    const obs = state.observations.filter(o => audits.some(a => a.id === o.audit_id));
    const total = audits.length;
    const planned = audits.filter(a => a.audit_status === "Planned").length;
    const progress = audits.filter(a => a.audit_status === "In Progress").length;
    const completed = audits.filter(a => a.audit_status === "Completed" || a.actual_completed_date).length;
    const open = obs.filter(o => o.status !== "Completed").length;
    const closed = obs.filter(o => o.status === "Completed").length;
    const overdue = obs.filter(isOverdue).length;
    const rate = obs.length ? Math.round(closed/obs.length*100) : 0;
    const deptCounts = {};
    obs.filter(o => o.status !== "Completed").forEach(o => {
      const dept = o.responsible_department || "Unassigned";
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    });
    const deptRows = Object.entries(deptCounts).sort((x,y)=>y[1]-x[1]).slice(0,6);
    const maxDept = Math.max(1,...deptRows.map(x=>x[1]));
    const upcoming = audits.filter(a => (a.planned_to_date || a.audit_date) >= todayKey() && a.audit_status !== "Completed").sort((a,b)=>(a.audit_date||"").localeCompare(b.audit_date||"")).slice(0,6);
    const overdueObs = obs.filter(isOverdue).slice(0,6);
    const counts = TYPES.map(t => ({type:t,count:audits.filter(a=>a.audit_type===t).length}));
    const max = Math.max(1,...counts.map(x=>x.count));
    return `
      <div class="au-hero">
        <div><div class="au-eyebrow">QUALITY • COMPLIANCE • ASSURANCE</div><h2>🛡️ Audits Control Centre</h2><p>Plan audits, track observations and monitor closure performance.</p></div>
        <div class="au-hero-actions"><button onclick="auditsOpenCategories()">＋ New Audit</button><button onclick="auditsExport('complete')">⬇ Excel Report</button></div>
      </div>
      <div class="au-section-head"><h3>📊 Audit Overview</h3><span class="muted">Live summary from your organization records</span></div>
      <div class="au-grid">
        <div class="au-kpi blue"><div class="au-kpi-top">TOTAL AUDITS <span class="au-kpi-icon">📋</span></div><strong>${total}</strong><small>Across all selected categories</small></div>
        <div class="au-kpi amber"><div class="au-kpi-top">PLANNED <span class="au-kpi-icon">🗓️</span></div><strong>${planned}</strong><small>Awaiting / scheduled audits</small></div>
        <div class="au-kpi teal"><div class="au-kpi-top">IN PROGRESS <span class="au-kpi-icon">🔄</span></div><strong>${progress}</strong><small>Audits currently underway</small></div>
        <div class="au-kpi green"><div class="au-kpi-top">COMPLETED <span class="au-kpi-icon">✅</span></div><strong>${completed}</strong><small>Actual completion recorded</small></div>
        <div class="au-kpi red"><div class="au-kpi-top">OVERDUE OBSERVATIONS <span class="au-kpi-icon">⚠️</span></div><strong>${overdue}</strong><small>Open beyond target date</small></div>
        <div class="au-kpi amber"><div class="au-kpi-top">FOLLOW-UP PENDING <span class="au-kpi-icon">🔎</span></div><strong>${audits.filter(a=>auditIsCompleted(a)&&observationSummary(a.id).open>0).length}</strong><small>Completed audits with open observations</small></div>
      </div>
      <div class="au-grid" style="grid-template-columns:minmax(0,1.25fr) minmax(230px,.75fr)">
        <div class="au-panel"><div class="au-section-head"><h3>🧭 Audit Category Mix</h3><span class="muted">${total} total</span></div>
          <div class="au-bars" style="margin-top:17px">${counts.map(x=>`<div class="au-bar-row"><span>${categoryIcon(x.type)} ${x.type}</span><div class="au-bar-track"><div class="au-bar-fill" style="width:${x.count/max*100}%"></div></div><b>${x.count}</b></div>`).join("")}</div>
        </div>
        <div class="au-panel"><div class="au-section-head"><h3>🎯 Observation Closure</h3></div>
          <div class="au-ring" style="--au-pct:${rate}%"><div><strong>${rate}%</strong><small>Closed observations</small></div></div>
          <div class="au-progress-line"><span style="width:${rate}%"></span></div>
          <p class="muted" style="text-align:center;margin-top:8px">✅ ${closed} completed &nbsp; • &nbsp; 🟠 ${open} open</p>
        </div>
      </div>
      <div class="au-grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
        <div class="au-panel"><div class="au-section-head"><h3>📌 Audit Status Breakdown</h3></div>
          <div class="au-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:12px">
            <div class="au-kpi amber" style="min-height:88px"><small>🗓️ Planned</small><strong>${planned}</strong></div>
            <div class="au-kpi teal" style="min-height:88px"><small>🔄 In Progress</small><strong>${progress}</strong></div>
            <div class="au-kpi green" style="min-height:88px"><small>✅ Completed</small><strong>${completed}</strong></div>
          </div>
          <div class="muted" style="margin-top:8px">Observation status: 🟠 ${open} Open · ✅ ${closed} Completed · ⚠️ ${overdue} Overdue</div>
        </div>
        <div class="au-panel"><div class="au-section-head"><h3>🏢 Pending by Department</h3></div>
          ${deptRows.length ? `<div class="au-bars" style="margin-top:13px">${deptRows.map(([name,count])=>`<div class="au-bar-row"><span title="${esc(name)}">${esc(name)}</span><div class="au-bar-track"><div class="au-bar-fill" style="width:${count/maxDept*100}%;background:linear-gradient(90deg,#f59e0b,#f97316)"></div></div><b>${count}</b></div>`).join("")}</div>` : `<div class="au-empty" style="margin-top:10px">No pending department observations.</div>`}
        </div>
      </div>
      <div class="au-grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
        <div class="au-panel"><div class="au-section-head"><h3>📅 Upcoming Audits</h3><span class="au-chip planned">Next scheduled</span></div>
          ${upcoming.length ? `<div class="au-overdue-list" style="margin-top:10px">${upcoming.map(a=>`<div class="au-observation"><b>${esc(a.audit_title)}</b><div class="muted">${dateLabel(a.audit_date)} – ${dateLabel(a.planned_to_date || a.audit_date)} · ${esc(a.audit_type)}</div>${statusChip(a.audit_status)}</div>`).join("")}</div>` : `<div class="au-empty" style="margin-top:10px">🎉 No upcoming audits in the current filter.</div>`}
        </div>
        <div class="au-panel"><div class="au-section-head"><h3>🚨 Overdue Observations</h3><span class="au-chip overdue">${overdue}</span></div>
          ${overdueObs.length ? `<div class="au-overdue-list" style="margin-top:10px">${overdueObs.map(o=>{const a=state.audits.find(x=>x.id===o.audit_id);return `<div class="au-overdue-item"><b>${esc(o.observation_details)}</b><div class="muted">${esc(a?.audit_title||"Audit")} · ${esc(o.responsible_department||"No department")}</div><small>Target: ${dateLabel(o.target_date)}</small></div>`}).join("")}</div>` : `<div class="au-empty" style="margin-top:10px">✨ No overdue observations.</div>`}
        </div>
      </div>`;
  }

  function renderList() {
    const rows = filteredAudits();
    const months = [...new Set(state.audits.map(a=>String(a.audit_date||"").slice(0,7)).filter(Boolean))].sort().reverse();
    return `<div class="au-panel">
      <div class="au-section-head"><h3>🗂️ Audit Register</h3><button class="au-btn primary" onclick="auditsOpenCategories()">＋ Create Audit</button></div>
      <div class="au-toolbar"><div class="au-filters">
        <input id="auSearch" placeholder="🔎 Search title, customer..." value="${esc(state.search)}" oninput="auditsSetFilter('search',this.value)">
        <select onchange="auditsSetFilter('type',this.value)"><option value="All">All audit types</option>${TYPES.map(t=>`<option ${state.filterType===t?"selected":""}>${t}</option>`).join("")}</select>
        <select onchange="auditsSetFilter('month',this.value)"><option value="All">All months</option>${months.map(m=>`<option value="${m}" ${state.filterMonth===m?"selected":""}>${m}</option>`).join("")}</select>
        <select onchange="auditsSetFilter('customer',this.value)"><option value="All">All customers</option>${[...new Set(state.audits.map(a=>a.customer_name).filter(Boolean))].sort().map(x=>`<option value="${esc(x)}" ${state.filterCustomer===x?"selected":""}>${esc(x)}</option>`).join("")}</select>
        <select onchange="auditsSetFilter('certification',this.value)"><option value="All">All certifications</option>${CERTS.map(x=>`<option value="${esc(x)}" ${state.filterCertification===x?"selected":""}>${esc(x)}</option>`).join("")}</select>
        <select onchange="auditsSetFilter('department',this.value)"><option value="All">All departments</option>${[...new Set(state.observations.map(o=>o.responsible_department).filter(Boolean))].sort().map(x=>`<option value="${esc(x)}" ${state.filterDepartment===x?"selected":""}>${esc(x)}</option>`).join("")}</select>
      </div><button class="au-btn" onclick="auditsClearFilters()">↺ Reset filters</button></div>
      ${rows.length ? `<div class="au-table-wrap"><table class="au-table"><thead><tr><th>Planned From</th><th>Planned To</th><th>Actual Start</th><th>Audit Type</th><th>Audit Title</th><th>Customer / Certification</th><th>Actual Completed</th><th>Status</th><th>Observations</th><th>Actions</th></tr></thead><tbody>
      ${rows.map(a=>{const os=observationsFor(a.id), overdue=os.filter(isOverdue).length, sm=observationSummary(a.id);return `<tr><td>${dateLabel(a.audit_date)}</td><td>${dateLabel(a.planned_to_date)}</td><td>${dateLabel(a.actual_start_date)}</td><td>${typeChip(a.audit_type)}</td><td><b>${esc(a.audit_title)}</b></td><td>${esc(a.customer_name||a.certification||a.external_agency_name||"—")}</td><td>${dateLabel(a.actual_completed_date)}</td><td>${statusChip(a.audit_status)}</td><td><span class="au-chip ${sm.status==="Closed"?"completed":sm.status==="Pending"?"open":"planned"}">${sm.total?`${sm.completed}/${sm.total} closed · ${overdue} overdue`:"No Observation – OK"}</span></td><td><div class="row"><button class="au-btn" onclick="auditsEdit('${a.id}')">✏️ Edit</button><button class="au-btn" onclick="auditsView('${a.id}')">👁️ View</button></div></td></tr>`}).join("")}
      </tbody></table></div>` : `<div class="au-empty">📭 No audit records match the current filters. Create your first audit to get started.</div>`}
    </div>`;
  }

  function render() {
    const host = $("audits");
    if (!host) return;
    host.innerHTML = `<div class="au-wrap">${renderDashboard()}
      <div class="au-section-head"><h3>📚 Audit Records</h3><span class="muted">Select a category to create an audit or manage existing records.</span></div>
      <div class="au-category-grid">
        ${TYPES.map(t=>`<button class="au-category" onclick="auditsOpenForm('${t}')"><span class="au-category-icon">${categoryIcon(t)}</span><span><b>${t} Audit</b><small>${t==="Internal"?"Internal process review":t==="External"?"External agency assessment":t==="Customer"?"Customer quality audit":"Management system certification"}</small></span></button>`).join("")}
      </div>${renderList()}</div>`;
  }

  function openModal(title, body, footer) {
    document.querySelector(".au-modal-backdrop")?.remove();
    const wrap=document.createElement("div");
    wrap.className="au-modal-backdrop";
    wrap.innerHTML=`<div class="au-modal" role="dialog" aria-modal="true"><div class="au-modal-head"><h3>${title}</h3><button class="au-btn" onclick="auditsCloseModal()">✕ Close</button></div><div class="au-modal-body">${body}</div><div class="au-modal-foot">${footer||""}</div></div>`;
    wrap.addEventListener("click",e=>{if(e.target===wrap)wrap.remove();});
    document.body.appendChild(wrap);
  }
  function formField(label,id,type="text",value="",required=false,extra="") {
    return `<div class="au-field"><label for="${id}">${label}${required?" *":""}</label><input id="${id}" type="${type}" value="${esc(value)}" ${required?"required":""} ${extra}></div>`;
  }
  window.auditsCloseModal=()=>document.querySelector(".au-modal-backdrop")?.remove();
  window.auditsOpenCategories=()=>document.querySelector("#audits .au-category-grid")?.scrollIntoView({behavior:"smooth",block:"center"});
  window.auditsOpenForm=(type)=>showAuditForm(type,null);
  window.auditsEdit=(id)=>{const a=state.audits.find(x=>x.id===id);if(a)showAuditForm(a.audit_type,a);};
  function showAuditForm(type,audit) {
    state.editingId=audit?.id||null;
    const existingObs=audit?observationsFor(audit.id):[];
    const customer = type==="Customer";
    const cert = type==="Certification";
    const external = type==="External";
    const body=`<form id="auAuditForm" class="au-form" onsubmit="return false">
      <div class="au-form-grid">
        <div class="au-field"><label>Audit Type</label><input value="${esc(type)}" disabled></div>
        ${formField("Planned Audit Date From","auAuditDate","date",audit?.audit_date||"",true)}
        ${formField("Planned Audit Date To","auPlannedToDate","date",audit?.planned_to_date||audit?.audit_date||"",true)}
        <div class="au-field full"><label>Audit Title *</label><input id="auAuditTitle" required value="${esc(audit?.audit_title||"")}" placeholder="Enter audit title / scope"></div>
        ${customer?formField("Customer Name","auCustomer","text",audit?.customer_name||"",true):""}
        ${cert?`<div class="au-field"><label>Certification *</label><select id="auCertification" required><option value="">Select certification</option>${CERTS.map(c=>`<option ${audit?.certification===c?"selected":""}>${c}</option>`).join("")}</select></div>`:""}
        ${external?formField("External Agency Name","auAgency","text",audit?.external_agency_name||"",false):""}
        <div class="au-field"><label>Audit Status</label><select id="auAuditStatus">${STATUS.map(s=>`<option ${ (audit?.audit_status||"Planned")===s?"selected":""}>${s}</option>`).join("")}</select></div>
        ${formField("Actual Audit Start Date","auActualStartDate","date",audit?.actual_start_date||"")}
        ${formField("Actual Audit Completed Date","auActualDate","date",audit?.actual_completed_date||"")}
      </div>
      <div class="au-section-head"><h3>🔎 Audit Observations</h3><button type="button" class="au-btn" onclick="auditsAddObservationRow()">＋ Add Observation</button></div>
      <div id="auObservationRows">${existingObs.map(o=>observationEditor(o)).join("")}</div>
      <p class="muted">Each observation has its own target date, responsible department and closure status.</p>
    </form>`;
    openModal(`${categoryIcon(type)} ${audit?"Update":"New"} ${esc(type)} Audit`,body,`<button class="au-btn" onclick="auditsCloseModal()">Cancel</button><button class="au-btn primary" onclick="auditsSave()">💾 Save Audit</button>`);
  }
  function observationEditor(o={}) {
    const id=o.id||"";
    return `<div class="au-observation" data-observation-id="${esc(id)}">
      <div class="au-observation-head"><b>Observation</b><button type="button" class="au-btn danger" onclick="this.closest('.au-observation').remove()">Remove</button></div>
      <div class="au-form-grid">
        <div class="au-field full"><label>Observation Details</label><textarea class="auObsDetails" placeholder="Describe the observation / finding">${esc(o.observation_details||"")}</textarea></div>
        <div class="au-field"><label>Target Date</label><input class="auObsTarget" type="date" value="${esc(o.target_date||"")}"></div>
        <div class="au-field"><label>Responsible Department</label><input class="auObsDept" value="${esc(o.responsible_department||"")}" placeholder="e.g. Production / QA"></div>
        <div class="au-field"><label>Observation Status</label><select class="auObsStatus"><option ${o.status!=="Completed"?"selected":""}>Open</option><option ${o.status==="Completed"?"selected":""}>Completed</option></select></div>
      </div>
    </div>`;
  }
  window.auditsAddObservationRow=()=>{$("auObservationRows")?.insertAdjacentHTML("beforeend",observationEditor());};
  window.auditsSave=async()=>{
    const client=getClient(),orgId=profile()?.organization_id,u=user();
    if(!client||!orgId){alert("Please sign in again.");return;}
    const type=document.querySelector(".au-modal-head h3")?.textContent.includes("Internal")?"Internal":
      document.querySelector(".au-modal-head h3")?.textContent.includes("External")?"External":
      document.querySelector(".au-modal-head h3")?.textContent.includes("Customer")?"Customer":"Certification";
    const auditDate=$("auAuditDate")?.value, plannedToDate=$("auPlannedToDate")?.value, actualStartDate=$("auActualStartDate")?.value, actualCompletedDate=$("auActualDate")?.value, title=$("auAuditTitle")?.value.trim();
    if(!auditDate||!plannedToDate||!title){alert("Please enter both planned audit dates and the audit title.");return;}
    if(plannedToDate < auditDate){alert("Planned Audit Date To cannot be earlier than Planned Audit Date From.");return;}
    if(actualStartDate && actualStartDate < auditDate){alert("Actual Audit Start Date cannot be earlier than Planned Audit Date From.");return;}
    if(actualCompletedDate && actualStartDate && actualCompletedDate < actualStartDate){alert("Actual Audit Completed Date cannot be earlier than Actual Audit Start Date.");return;}
    const old=state.editingId?state.audits.find(a=>a.id===state.editingId):null;
    const oldWasCompleted=auditIsCompleted(old);
    const oldObs=new Map((old?observationsFor(old.id):[]).map(o=>[o.id,{observation_details:o.observation_details||"",target_date:o.target_date||null,responsible_department:o.responsible_department||null,status:o.status||"Open"}]));
    const payload={organization_id:orgId,audit_date:auditDate,planned_to_date:plannedToDate,actual_start_date:actualStartDate||null,audit_type:old?.audit_type||type,audit_title:title,
      customer_name:$("auCustomer")?.value.trim()||null,certification:$("auCertification")?.value||null,
      external_agency_name:$("auAgency")?.value.trim()||null,actual_completed_date:actualCompletedDate||null,
      audit_status:actualCompletedDate ? "Completed" : (actualStartDate ? "In Progress" : ($("auAuditStatus")?.value||"Planned")),updated_at:new Date().toISOString()};
    if(!payload.actual_completed_date && payload.audit_status==="Completed"){alert("Enter the actual audit completed date before marking the audit Completed.");return;}
    try{
      let saved;
      if(old){const r=await client.from("audits").update(payload).eq("id",old.id).eq("organization_id",orgId).select().single();if(r.error)throw r.error;saved=r.data;}
      else{payload.created_by=u?.id||null;const r=await client.from("audits").insert(payload).select().single();if(r.error)throw r.error;saved=r.data;}
      const cards=[...document.querySelectorAll("#auObservationRows .au-observation")];
      const existingIds=[];
      let observationsChanged=false;
      for(const card of cards){
        const details=card.querySelector(".auObsDetails").value.trim();
        if(!details)continue;
        const op={organization_id:orgId,audit_id:saved.id,observation_details:details,target_date:card.querySelector(".auObsTarget").value||null,
          responsible_department:card.querySelector(".auObsDept").value.trim()||null,status:card.querySelector(".auObsStatus").value,updated_at:new Date().toISOString()};
        const oid=card.dataset.observationId;
        if(oid){
          const before=oldObs.get(oid);
          const changed=!before || before.observation_details!==op.observation_details || before.target_date!==op.target_date || before.responsible_department!==op.responsible_department || before.status!==op.status;
          if(changed){
            observationsChanged=true;
            const r=await client.from("audit_observations").update(op).eq("id",oid).eq("organization_id",orgId).select("id").single();if(r.error)throw r.error;
          }
          existingIds.push(oid);
        }else{
          observationsChanged=true;
          const r=await client.from("audit_observations").insert({...op,created_by:u?.id||null}).select("id").single();if(r.error)throw r.error;existingIds.push(r.data.id);
        }
      }
      if(old){
        const stale=observationsFor(old.id).filter(o=>!existingIds.includes(o.id)).map(o=>o.id);
        if(stale.length){observationsChanged=true;const r=await client.from("audit_observations").delete().in("id",stale).eq("organization_id",orgId);if(r.error)throw r.error;}
      }
      const auditJustCompleted=!oldWasCompleted && auditIsCompleted(saved);
      window.auditsCloseModal();
      await window.renderAudits();
      if (typeof toast === "function") toast("Audit saved successfully.");
      if(auditIsCompleted(saved) && (auditJustCompleted || observationsChanged)){
        await window.auditsShowObservationReview(saved.id, auditJustCompleted ? "Audit completion review" : "Observation update review");
      }
    }catch(e){console.error(e);alert("Unable to save audit: "+(e.message||e));}
  };

  async function fetchAuditHistory(auditId){
    const client=getClient(),orgId=profile()?.organization_id;
    const r=await client.from("audit_observation_history").select("*").eq("audit_id",auditId).eq("organization_id",orgId).order("created_at",{ascending:false}).limit(60);
    if(r.error)throw r.error;
    return r.data||[];
  }
  function historyHtml(rows){
    if(!rows.length)return '<div class="au-empty">No observation activity has been recorded yet.</div>';
    return `<div class="au-history">${rows.map(h=>{
      const snap=h.observation_snapshot||{};
      const action=h.action==="INSERT"?"🆕 Observation added":h.action==="DELETE"?"🗑️ Observation removed":"✏️ Observation updated";
      const detail=snap.observation_details||"Observation details unavailable";
      const oldText=h.old_values?JSON.stringify(h.old_values):"";
      const newText=h.new_values?JSON.stringify(h.new_values):"";
      return `<div class="au-history-item"><b>${action}</b> <small>· ${esc(h.actor_name||"User")} · ${esc(new Date(h.created_at).toLocaleString())}</small><p>${esc(detail)}</p>${oldText||newText?`<small>Change detail: ${esc(oldText?`Before: ${oldText} `:"")}${esc(newText?`After: ${newText}`:"")}</small>`:""}</div>`;
    }).join("")}</div>`;
  }
  window.auditsShowObservationReview=async(auditId,reason="Observation review")=>{
    const audit=state.audits.find(a=>a.id===auditId);
    if(!audit||!auditIsCompleted(audit))return;
    const sm=observationSummary(auditId);
    const observationState=sm.total===0?"NO OBSERVATION – OK":sm.open===0?"YES – All observations completed":"NO – Follow-up pending";
    const obsTone=sm.total===0||sm.open===0?"#166534":"#b45309";
    const body=`<p class="muted">${esc(reason)} · Please review the two independent completion states below.</p>
      <div class="au-review-grid">
        <div class="au-review-card audit"><h4>🛡️ Audit completed?</h4><div class="au-review-state">YES · COMPLETED</div><p class="muted">Actual completion date: <b>${dateLabel(audit.actual_completed_date)}</b></p><small>Audit completion remains complete regardless of observation follow-up.</small></div>
        <div class="au-review-card obs"><h4>🔎 Observations completed?</h4><div class="au-review-state" style="color:${obsTone}">${esc(observationState)}</div>
          ${sm.total?`<p><b>${sm.total}</b> total · <b>${sm.completed}</b> completed · <b>${sm.open}</b> open</p><div class="au-progress-line"><span style="width:${Math.round(sm.completed/sm.total*100)}%"></span></div>`:`<p>No observations are recorded for this audit.</p>`}
          <small>${sm.status==="Closed"?"All observations are closed.":sm.status==="Pending"?"The audit stays completed; open observations remain pending.":"No observation closure is required."}</small>
        </div>
      </div>
      ${sm.total===0?'<div class="au-empty">✅ NO OBSERVATION – OK. Confirm that no observation was raised during this audit.</div>':sm.open?'<div class="au-empty">⚠️ Observation closure is pending. Complete each observation individually; this popup cannot close open observations.</div>':'<div class="au-empty">🎉 All observations are completed. Confirm the observation closure review.</div>'}`;
    const footer=`<button class="au-btn" onclick="auditsCloseModal()">Review later</button><button class="au-btn primary" onclick="auditsConfirmObservationReview('${auditId}')">${sm.total===0?"✓ Confirm No Observation":sm.open?"✓ Acknowledge Pending Observations":"✓ Confirm Observation Closure"}</button>`;
    openModal("📋 Audit & Observation Completion Review",body,footer);
  };
  window.auditsConfirmObservationReview=async(auditId)=>{
    const client=getClient(),orgId=profile()?.organization_id,u=user();
    try{
      const r=await client.from("audits").update({observation_reviewed_at:new Date().toISOString(),observation_reviewed_by:u?.id||null,updated_at:new Date().toISOString()}).eq("id",auditId).eq("organization_id",orgId);
      if(r.error)throw r.error;
      window.auditsCloseModal();
      await window.renderAudits();
      if(typeof toast==="function")toast("Observation review confirmation saved. Audit completion remains unchanged.");
      else alert("Observation review confirmation saved.");
    }catch(e){console.error(e);alert("Unable to save observation review: "+(e.message||e));}
  };
  window.auditsView=async(id)=>{
    const a=state.audits.find(x=>x.id===id);if(!a)return;
    const obs=observationsFor(id), sm=observationSummary(id);
    const obsHtml=obs.length?obs.map(o=>`<div class="au-observation"><b>${esc(o.observation_details)}</b><p class="muted">Target: ${dateLabel(o.target_date)} · Department: ${esc(o.responsible_department||"—")}</p>${isOverdue(o)?'<span class="au-chip overdue">⚠️ Overdue</span>':`<span class="au-chip ${o.status==="Completed"?"completed":"open"}">${o.status==="Completed"?"✅":"🟠"} ${esc(o.status)}</span>`}</div>`).join(""):'<div class="au-empty">NO OBSERVATION – OK</div>';
    openModal(`📋 ${esc(a.audit_title)}`,`<div class="au-grid"><div class="au-kpi blue"><div class="au-kpi-top">AUDIT TYPE</div><strong style="font-size:19px">${esc(a.audit_type)}</strong></div><div class="au-kpi teal"><div class="au-kpi-top">PLANNED FROM – TO</div><strong style="font-size:16px">${dateLabel(a.audit_date)} – ${dateLabel(a.planned_to_date||a.audit_date)}</strong></div><div class="au-kpi amber"><div class="au-kpi-top">ACTUAL START</div><strong style="font-size:19px">${dateLabel(a.actual_start_date)}</strong></div><div class="au-kpi green"><div class="au-kpi-top">ACTUAL COMPLETED</div><strong style="font-size:19px">${dateLabel(a.actual_completed_date)}</strong></div></div><p>${statusChip(a.audit_status)}</p>
      <div class="au-review-grid"><div class="au-review-card audit"><h4>🛡️ Audit completed?</h4><div class="au-review-state">${auditIsCompleted(a)?"YES":"NO"}</div><small>${dateLabel(a.actual_completed_date)}</small></div><div class="au-review-card obs"><h4>🔎 Observation closure</h4><div class="au-review-state" style="color:${sm.open?"#b45309":"#166534"}">${sm.total?`${sm.completed}/${sm.total} completed`:"NO OBSERVATION – OK"}</div><small>${sm.status} · ${sm.open} open</small></div></div>
      <h3 style="margin-top:15px">🔎 Observations (${obs.length})</h3>${obsHtml}
      <div class="au-section-head" style="margin-top:18px"><h3>🕘 Observation Activity History</h3><span class="muted">Latest 60 changes</span></div><div id="auHistoryList" class="au-empty">Loading observation history…</div>`,
      `<button class="au-btn" onclick="auditsCloseModal()">Close</button>${auditIsCompleted(a)?`<button class="au-btn green" onclick="auditsShowObservationReview('${id}','Manual completion review')">Review completion</button>`:""}<button class="au-btn primary" onclick="auditsCloseModal();auditsEdit('${id}')">✏️ Edit Audit / Observations</button>`);
    try{
      const rows=await fetchAuditHistory(id);
      const target=$("auHistoryList");if(target)target.className="";
      if(target)target.innerHTML=historyHtml(rows);
    }catch(e){const target=$("auHistoryList");if(target)target.innerHTML=`<div class="au-empty">⚠️ Activity history unavailable: ${esc(e.message||e)}. Apply the workflow database migration.</div>`;}
  };
  window.auditsSetFilter=(key,value)=>{if(key==="type")state.filterType=value;if(key==="month")state.filterMonth=value;if(key==="customer")state.filterCustomer=value;if(key==="certification")state.filterCertification=value;if(key==="department")state.filterDepartment=value;if(key==="search"){state.search=value;const pos=$("auSearch")?.selectionStart;render();const input=$("auSearch");if(input){input.focus();input.setSelectionRange(pos,pos);}}else render();};
  window.auditsClearFilters=()=>{state.filterType="All";state.filterMonth="All";state.filterCustomer="All";state.filterCertification="All";state.filterDepartment="All";state.search="";render();};
  window.auditsExport=(kind)=>{
    if(!window.XLSX){alert("Excel export library is not loaded. Refresh the page and try again.");return;}
    const audits=filteredAudits();
    const summary=audits.map(a=>({ "Planned Audit Date From":a.audit_date,"Planned Audit Date To":a.planned_to_date||"","Actual Audit Start Date":a.actual_start_date||"","Audit Type":a.audit_type,"Audit Title":a.audit_title,"Customer":a.customer_name||"","Certification":a.certification||"","External Agency":a.external_agency_name||"","Actual Audit Completed Date":a.actual_completed_date||"","Audit Status":a.audit_status,"Observation Closure":observationSummary(a.id).status,"Total Observations":observationSummary(a.id).total,"Completed Observations":observationSummary(a.id).completed,"Open Observations":observationSummary(a.id).open,"Observation Review Date":a.observation_reviewed_at||"" }));
    const obs=state.observations.filter(o=>audits.some(a=>a.id===o.audit_id)).map(o=>{const a=audits.find(x=>x.id===o.audit_id);return {"Audit Title":a?.audit_title||"","Audit Type":a?.audit_type||"","Observation":o.observation_details,"Target Date":o.target_date||"","Responsible Department":o.responsible_department||"","Observation Status":o.status,"Overdue":isOverdue(o)?"Yes":"No"};});
    const wb=XLSX.utils.book_new();
    if(kind==="summary"||kind==="complete")XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(summary),"Audit Summary");
    if(kind==="observations"||kind==="complete")XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(obs),"Observations");
    XLSX.writeFile(wb,`Audit_${kind}_Report_${todayKey()}.xlsx`);
  };

  window.renderAudits=async function(){
    injectStyles();
    const host=$("audits");
    if(!host)return;
    host.innerHTML='<div class="au-empty">⏳ Loading audit records...</div>';
    try{await loadData();render();}
    catch(e){console.error("Audits load error",e);host.innerHTML=`<div class="au-empty">⚠️ Unable to load Audits: ${esc(e.message||e)}<br><small>Check that the Audits database migration has been applied and access policies permit this organization.</small></div>`;}
  };

  // Add the new menu item after the existing application navigation is built.
  function addNav(){
    const sidebar=$("sidebar");
    if(!sidebar||sidebar.querySelector('[data-page="audits"]'))return;
    if(!sidebar.querySelector(".nav"))return;
    const btn=document.createElement("button");
    btn.type="button";btn.className="nav";btn.dataset.page="audits";btn.innerHTML="🛡️ Audits";
    btn.addEventListener("click",()=>loadPage("audits"));
    sidebar.appendChild(btn);
  }
  document.addEventListener("DOMContentLoaded",()=>{
    const side=$("sidebar");
    if(side){new MutationObserver(addNav).observe(side,{childList:true,subtree:true});addNav();}
  });
  window.addEventListener("load",addNav);
})();
