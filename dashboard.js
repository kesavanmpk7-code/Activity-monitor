/* =========================================================
   STANDARD PLANNER - DASHBOARD (Part 1 of 5)
   ========================================================= */

(function () {
  "use strict";

  const DASHBOARD_STYLE_ID = "standardPlannerDashboardStyles";

  function dashEl(id) {
    return document.getElementById(id);
  }

  function dashDb() {
    if (typeof db !== "undefined" && db) return db;
    return window.db || null;
  }

  function dashUser() {
    if (typeof currentUser !== "undefined" && currentUser) return currentUser;
    return window.currentUser || window.loggedInUser || null;
  }

  function dashProfile() {
    if (typeof currentProfile !== "undefined" && currentProfile) return currentProfile;
    return window.currentProfile || null;
  }

  function dashEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function dashDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function dashDateKey(value) {
    const d = dashDate(value);
    if (!d) return "";
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  }

  function dashTodayKey() {
    return dashDateKey(new Date());
  }

  function dashFormatDate(value) {
    const d = dashDate(value);
    if (!d) return "-";
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" });
  }

  function dashIsCompleted(activity) {
    const status = String(activity.status || "").toLowerCase();
    return status.includes("completed") || status.includes("closed") || Number(activity.progress || 0) >= 100;
  }

  function dashProgress(activity) {
    let p = Number(activity.progress || 0);
    if (dashIsCompleted(activity)) p = 100;
    return Math.max(0, Math.min(100, p));
  }

  function dashStatus(activity) {
    return activity.status || "Not Started";
  }

  function dashActivityName(activity) {
    return activity.title || activity.description || "Untitled Activity";
  }

  function dashActivityKey(activity) {
    return activity.id ?? activity.activity_id ?? "";
  }

  function dashInjectStyles() {
    const existing = dashEl(DASHBOARD_STYLE_ID);
    if (existing) existing.remove();

    const style = document.createElement("style");
    style.id = DASHBOARD_STYLE_ID;
    style.textContent = `
      .db-wrap { display:flex; flex-direction:column; gap:16px; }
      .db-heading { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }
      .db-heading h2 { margin:0; }
      .db-card-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; }
      .db-card-head h3 { margin:0; font-size:17px; }
      .db-head-actions { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
      .db-muted { color:var(--muted,#64748b); font-size:13px; }
      .db-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:12px; }
      .db-kpi { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; transition:transform .22s ease,box-shadow .22s ease; animation:dbFadeUp .45s both; }
      .db-kpi:hover { transform:translateY(-4px); box-shadow:0 9px 24px #00000012; }
      .db-kpi-label { font-size:13px; color:var(--muted,#64748b); }
      .db-kpi-value { font-size:27px; font-weight:700; margin-top:7px; }
      .db-danger { color:#dc2626; } .db-warning { color:#d97706; } .db-success { color:#16803c; }
      .db-card { background:var(--card,#fff); border:1px solid var(--border,#ddd); border-radius:10px; padding:15px; min-width:0; animation:dbFadeUp .35s ease both; }
      .db-card > h3 { margin:0 0 12px; font-size:17px; }
      .db-table-wrap { width:100%; overflow-x:auto; }
      .db-table { width:100%; border-collapse:collapse; min-width:650px; font-size:13px; }
      .db-table th,.db-table td { padding:10px 9px; border-bottom:1px solid var(--border,#ddd); text-align:left; vertical-align:middle; }
      .db-table th { background:var(--surface,#f5f5f5); font-weight:600; white-space:nowrap; }
      .db-link { border:0; background:none; padding:0; color:var(--primary,#2563eb); cursor:pointer; text-align:left; font-weight:600; }
      .db-btn { border:1px solid var(--border,#ccc); border-radius:6px; padding:6px 11px; background:var(--card,#fff); color:var(--text,#1e293b); cursor:pointer; font-size:12.5px; font-weight:500; }
      .db-btn:hover { background:var(--surface,#f1f5f9); }
      .db-btn.active { background:var(--primary,#2563eb); color:#fff; border-color:var(--primary,#2563eb); }
      .db-btn-excel { border:1px solid #16a34a; border-radius:6px; padding:6px 11px; background:#f0fdf4; color:#15803d; cursor:pointer; font-size:12.5px; font-weight:600; display:inline-flex; align-items:center; gap:5px; }
      .db-btn-excel:hover { background:#dcfce7; border-color:#15803d; }
      .db-btn-row { display:flex; flex-wrap:wrap; gap:6px; margin:0; }
      .db-chart { display:grid; grid-template-columns:repeat(7,minmax(45px,1fr)); gap:9px; align-items:end; min-height:180px; }
      .db-chart-day { text-align:center; min-width:0; }
      .db-chart-bars { height:135px; display:flex; justify-content:center; align-items:end; gap:4px; border-bottom:1px solid #aaa; }
      .db-chart-bar { width:18px; min-height:2px; border-radius:4px 4px 0 0; position:relative; }
      .db-chart-bar.created { background:#3b82f6; } .db-chart-bar.assigned { background:#f59e0b; } .db-chart-bar.completed { background:#16a34a; }
      .db-chart-count { font-size:11px; margin-bottom:3px; } .db-chart-label { font-size:11px; margin-top:6px; }
      .db-legend { display:flex; flex-wrap:wrap; gap:14px; font-size:12px; margin-bottom:10px; }
      .db-legend span:before { content:""; display:inline-block; width:9px; height:9px; margin-right:5px; border-radius:2px; background:currentColor; }
      @keyframes dbFadeUp { from { opacity:0; transform:translateY(9px) } to { opacity:1; transform:translateY(0) } }
      .db-gantt-shell { width:100%; overflow-x:auto; border:1px solid var(--border,#cbd5e1); border-radius:8px; background:var(--card,#fff); }
      .db-gantt-grid { width:100%; min-width:max-content; }
      .db-gantt-head,.db-gantt-line { display:grid; align-items:stretch; }
      .db-gantt-head { position:sticky; top:0; z-index:3; background:var(--surface,#f8fafc); border-bottom:1px solid var(--border,#cbd5e1); }
      .db-gantt-label-head,.db-gantt-label { width:270px; min-width:270px; box-sizing:border-box; padding:10px 12px; border-right:1px solid var(--border,#cbd5e1); }
      .db-gantt-date { box-sizing:border-box; text-align:center; padding:7px 2px; border-right:1px solid var(--border,#e2e8f0); font-size:10px; color:var(--muted,#64748b); }
      .db-gantt-date strong { display:block; font-size:12px; color:var(--text,#0f172a); margin:1px 0; }
      .db-gantt-date.today { background:#dbeafe; color:#1d4ed8; font-weight:700; }
      .db-gantt-line { min-height:66px; border-top:1px solid var(--border,#e2e8f0); }
      .db-gantt-label { display:flex; flex-direction:column; justify-content:center; gap:3px; position:sticky; left:0; z-index:2; background:var(--card,#fff); }
      .db-gantt-timeline { display:grid; position:relative; min-height:66px; width:100%; }
      .db-gantt-cell { border-right:1px solid var(--border,#f1f5f9); min-height:66px; box-sizing:border-box; }
      .db-gantt-cell.today { background:#eff6ff; }
      .db-gantt-today-line { position:absolute; top:0; bottom:0; width:2px; background:#2563eb; z-index:1; pointer-events:none; }
      .db-gantt-span { position:absolute; top:24px; height:22px; border-radius:11px; background:linear-gradient(90deg,#93c5fd 0%,#3b82f6 100%); box-shadow:0 2px 6px rgba(37,99,235,0.22); overflow:visible; z-index:2; animation:dbBarIn .55s ease both; }
      .db-gantt-span.overdue { background:linear-gradient(90deg,#fca5a5 0%,#ef4444 100%); }
      .db-gantt-span-fill { height:100%; border-radius:11px; background:linear-gradient(90deg,#15803d 0%,#22c55e 100%); transition:width .6s ease; }
      .db-gantt-runner { position:absolute; top:-17px; transform:translateX(-50%); font-size:17px; line-height:1; z-index:4; pointer-events:none; animation:dbActionSprint 0.65s ease-in-out infinite alternate; }
      @keyframes dbActionSprint {
        0%   { transform:translateX(calc(-50% - 3px)) translateY(0px) rotate(-6deg); }
        50%  { transform:translateX(-50%) translateY(-3px) rotate(0deg); }
        100% { transform:translateX(calc(-50% + 4px)) translateY(0px) rotate(6deg); }
      }
      .db-gantt-target-pin { position:absolute; right:-8px; top:50%; transform:translateY(-50%); font-size:16px; line-height:1; z-index:3; pointer-events:none; }
      .db-gantt-target-beyond { position:absolute; right:4px; top:50%; transform:translateY(-50%); font-size:11px; font-weight:700; color:#fff; background:rgba(15,23,42,0.45); padding:1px 5px; border-radius:8px; z-index:3; pointer-events:none; }
      .db-gantt-legend { display:flex; gap:14px; flex-wrap:wrap; align-items:center; font-size:11.5px; padding:8px 2px; color:var(--muted,#475569); }
      .db-gantt-dot { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:5px; background:#3b82f6; vertical-align:middle; }
      .db-gantt-dot.done { background:#16a34a; } .db-gantt-dot.late { background:#ef4444; }
      .db-modal-backdrop { position:fixed; inset:0; background:#0008; z-index:9999; display:flex; align-items:center; justify-content:center; padding:15px; }
      .db-modal { width:min(550px,100%); max-height:90vh; overflow:auto; background:var(--card,#fff); color:var(--text,inherit); border-radius:12px; padding:20px; }
.db-field { display:flex; flex-direction:column; gap:5px; margin:12px 0; }
.db-field input,.db-field select,.db-field textarea { width:100%; padding:9px; border:1px solid var(--border,#ccc); border-radius:6px; background:var(--card,#fff); color:inherit; box-sizing:border-box; }
.db-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:15px; }
`;
document.head.appendChild(style);
  }
   
