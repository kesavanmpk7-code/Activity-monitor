/* Follow-up Activity module: department dashboard, register and action updates. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  const date = (v) => v ? new Date(String(v).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB") : "—";
  let rows = [], depts = [];
  const org = () => window.currentProfile?.organization_id;
  const status = (r) => String(r.status || "Open").trim().toLowerCase();
  const overdue = (r) => status(r) !== "completed" && !!r.target_date && String(r.target_date).slice(0, 10) < today();
  const activityTypes = () => [...new Set(rows.map(r => String(r.type || "Other").trim()).filter(Boolean))].sort();

  window.renderFollowups = async function () {
    const host = $("followups");
    if (!host) return;
    host.innerHTML = '<div class="fu-card">⏳ Loading Follow-up Dashboard…</div>';
    if (!window.db || !org()) {
      host.innerHTML = '<div class="fu-card fu-error">Session/database unavailable. Please sign in again.</div>';
      return;
    }
    try {
      const [a, b] = await Promise.all([
        window.db.from("followup_activities").select("*").eq("organization_id", org()).order("target_date", { ascending: true }),
        window.db.from("departments").select("name,responsibility_name").eq("organization_id", org()).order("name")
      ]);
      if (a.error) throw a.error;
      if (b.error) throw b.error;
      rows = a.data || [];
      depts = b.data || [];
      render();
    } catch (e) {
      host.innerHTML = `<div class="fu-card fu-error">⚠️ Follow-up module load failed: ${esc(e.message)}<p>Check that the Follow-up migration SQL has been applied and the signed-in user has access.</p></div>`;
    }
  };

  function filteredRows() {
    const type = $("fuDeptTypeFilter")?.value || "all";
    return rows.filter(r => type === "all" || String(r.type || "Other") === type);
  }

  function render() {
    const host = $("followups");
    const open = rows.filter(r => status(r) === "open").length;
    const prog = rows.filter(r => status(r) === "in progress").length;
    const done = rows.filter(r => status(r) === "completed").length;
    const late = rows.filter(overdue).length;
    const typeOptions = activityTypes().map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    host.innerHTML = `
      <div class="fu-wrap">
        <div class="fu-create-bar"><span>➕ Add a new observation or improvement action</span><button type="button" class="fu-create-main" onclick="window.fuNew()">＋ CREATE FOLLOW-UP ACTIVITY</button></div>
        <div class="fu-hero"><div><small>MR ACTION MONITORING</small><h2>📌 Follow-up Activity Dashboard</h2><p>Observations · Improvement actions · Department commitments</p></div><button type="button" class="fu-add" onclick="window.fuNew()">＋ Create Follow-up Activity</button></div>
        <div class="fu-kpis">
          <div class="fu-kpi blue"><span>📋 Total</span><b>${rows.length}</b></div><div class="fu-kpi amber"><span>🟠 Open</span><b>${open}</b></div><div class="fu-kpi purple"><span>🔄 In Progress</span><b>${prog}</b></div><div class="fu-kpi red"><span>🚨 Overdue</span><b>${late}</b></div><div class="fu-kpi green"><span>✅ Completed</span><b>${done}</b></div>
        </div>
        <section class="fu-card">
          <div class="fu-head"><h3>🏢 Department-wise Follow-up</h3><label class="fu-filter-label">Filter by Activity Type <select id="fuDeptTypeFilter" onchange="fuRenderDepartmentTable()"><option value="all">All Activity Types</option>${typeOptions}</select></label></div>
          <div class="fu-table-scroll"><table class="fu-table fu-dept-table"><thead><tr><th>S. No.</th><th>Department</th><th>Responsibility</th><th>Open Points</th><th>Completed Points</th><th>Completed %</th><th>Overdue Points</th></tr></thead><tbody id="fuDeptRows"></tbody></table></div>
        </section>
        <section class="fu-card fu-chart-card">
          <div class="fu-head"><h3>📊 Department-wise Follow-up Analysis</h3><small class="fu-chart-note">Based on the selected Activity Type filter</small></div>
          <div id="fuDeptChart" class="fu-chart-wrap" role="img" aria-label="Combined column and line chart showing total points, open points and completion percentage by department"></div>
        </section>
        <section class="fu-card">
          <div class="fu-head"><h3>🗂️ Follow-up Activity Register</h3><div class="fu-register-actions"><label>Filter by Status <select id="fuFilter" onchange="fuRenderTable()"><option value="all">All Status</option><option>Open</option><option>In Progress</option><option>Completed</option><option>Overdue</option></select></label><button type="button" class="fu-export" onclick="fuExportExcel()">⬇ Export Complete Excel</button><button type="button" class="fu-add-small" onclick="fuNew()">＋ Create Follow-up</button></div></div>
          <div class="fu-table-scroll"><table class="fu-table"><thead><tr><th>S. No.</th><th>📅 Date</th><th>Type</th><th>Sub Class</th><th>Department</th><th>Observation / Improvement</th><th>Target Date</th><th>Responsibility</th><th>Status</th><th>Action Taken</th><th>Update</th></tr></thead><tbody id="fuRows"></tbody></table></div>
        </section>
      </div>`;
    window.fuRenderDepartmentTable();
    window.fuRenderTable();
  }

  window.fuRenderDepartmentTable = function () {
    const body = $("fuDeptRows");
    if (!body) return;
    const list = filteredRows();
    const names = [...new Set([...depts.map(d => d.name), ...list.map(r => r.department)].filter(Boolean))].sort();
    body.innerHTML = names.map((name, i) => {
      const dept = depts.find(d => d.name === name);
      const items = list.filter(r => r.department === name);
      const completed = items.filter(r => status(r) === "completed").length;
      const openCount = items.length - completed;
      const late = items.filter(overdue).length;
      const total = items.length;
      const pct = total ? Math.round(completed / total * 100) : 0;
      const tone = pct > 90 ? "good" : pct >= 51 ? "mid" : "low";
      return `<tr><td>${i + 1}</td><td><strong>${esc(name)}</strong></td><td>${esc(dept?.responsibility_name || items.find(r => r.responsibility_name)?.responsibility_name || "—")}</td><td><span class="fu-count open">${openCount}</span></td><td><span class="fu-count done">${completed}</span></td><td><div class="fu-percent ${tone}"><strong>${pct}%</strong><span><i style="width:${pct}%"></i></span></div></td><td><span class="fu-count ${late ? "late" : "clear"}">${late}</span></td></tr>`;
    }).join("") || '<tr><td colspan="7" class="fu-empty">No department records found.</td></tr>';
    renderDepartmentChart(names, list);
  };

  function renderDepartmentChart(names, list) {
    const host = $("fuDeptChart");
    if (!host) return;
    const data = names.map(name => {
      const items = list.filter(r => r.department === name);
      const completed = items.filter(r => status(r) === "completed").length;
      const total = items.length;
      return { name, total, open: total - completed, pct: total ? completed / total * 100 : 0 };
    });
    if (!data.length || !data.some(d => d.total)) {
      host.innerHTML = '<div class="fu-empty">No department data available for this Activity Type.</div>';
      return;
    }
    const W = Math.max(760, data.length * 125 + 110), H = 390, left = 58, right = 58, top = 34, bottom = 105;
    const plotW = W - left - right, plotH = H - top - bottom, maxVal = Math.max(5, ...data.map(d => d.total));
    const y = v => top + plotH - (v / maxVal) * plotH;
    const yp = v => top + plotH - (v / 100) * plotH;
    const group = plotW / data.length, bw = Math.min(30, group * .25);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="fu-chart-svg" xmlns="http://www.w3.org/2000/svg" role="img">`;
    for (let t = 0; t <= 4; t++) {
      const val = maxVal * t / 4, yy = y(val), pct = t * 25;
      svg += `<line x1="${left}" y1="${yy}" x2="${W-right}" y2="${yy}" stroke="#dbe3ee" stroke-dasharray="4 4"/><text x="${left-10}" y="${yy+4}" text-anchor="end" font-size="11" fill="#475569">${Math.round(val)}</text><text x="${W-right+10}" y="${yy+4}" font-size="11" fill="#15803d">${pct}%</text>`;
    }
    svg += `<text x="${left}" y="17" font-size="11" fill="#334155">Points</text><text x="${W-right}" y="17" text-anchor="end" font-size="11" fill="#15803d">Completion %</text>`;
    const pts = [];
    data.forEach((d, i) => {
      const cx = left + group * (i + .5), x1 = cx - bw - 3, x2 = cx + 3;
      const totalY = y(d.total), openY = y(d.open), lineY = yp(d.pct);
      svg += `<rect x="${x1}" y="${totalY}" width="${bw}" height="${Math.max(0, top+plotH-totalY)}" rx="3" fill="#2563eb"/><text x="${x1+bw/2}" y="${Math.max(15,totalY-7)}" text-anchor="middle" font-size="11" font-weight="700" fill="#1d4ed8">${d.total}</text>`;
      svg += `<rect x="${x2}" y="${openY}" width="${bw}" height="${Math.max(0, top+plotH-openY)}" rx="3" fill="#ef4444"/><text x="${x2+bw/2}" y="${Math.max(15,openY-7)}" text-anchor="middle" font-size="11" font-weight="700" fill="#b91c1c">${d.open}</text>`;
      pts.push(`${cx},${lineY}`);
      svg += `<text x="${cx}" y="${top+plotH+22}" text-anchor="middle" font-size="11" fill="#334155">${esc(d.name.length>17?d.name.slice(0,15)+"…":d.name)}</text>`;
      svg += `<title>${esc(d.name)}: Total ${d.total}, Open ${d.open}, Completed ${d.total-d.open}, Completion ${Math.round(d.pct)}%</title>`;
    });
    svg += `<polyline points="${pts.join(" ")}" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    data.forEach((d,i)=>{const cx=left+group*(i+.5), yy=yp(d.pct);svg+=`<circle cx="${cx}" cy="${yy}" r="5" fill="#16a34a" stroke="#fff" stroke-width="2"/><text x="${cx}" y="${Math.max(13,yy-11)}" text-anchor="middle" font-size="11" font-weight="800" fill="#15803d">${Math.round(d.pct)}%</text>`;});
    svg += `<g transform="translate(${left+plotW/2-190},${H-24}"><rect x="0" y="-9" width="12" height="12" rx="2" fill="#2563eb"/><text x="18" y="1" font-size="11" fill="#334155">Total Points</text><rect x="112" y="-9" width="12" height="12" rx="2" fill="#ef4444"/><text x="130" y="1" font-size="11" fill="#334155">Open Points</text><line x1="235" y1="-3" x2="255" y2="-3" stroke="#16a34a" stroke-width="3"/><circle cx="245" cy="-3" r="3" fill="#16a34a"/><text x="262" y="1" font-size="11" fill="#334155">Completion %</text></g></svg>`;
    host.innerHTML = svg;
  }

  window.fuRenderTable = function () {
    const f = $("fuFilter")?.value || "all";
    const list = rows.filter(r => f === "all" || (f === "Overdue" ? overdue(r) : status(r) === f.toLowerCase()));
    const body = $("fuRows");
    if (!body) return;
    body.innerHTML = list.map((r, i) => `<tr><td>${i + 1}</td><td>${date(r.created_date || r.created_at)}</td><td>${esc(r.type)}</td><td>${esc(r.sub_class)}</td><td>${esc(r.department)}</td><td class="fu-observation">${esc(r.observation)}</td><td>${date(r.target_date)}</td><td>${esc(r.responsibility_name || r.responsibility || "—")}</td><td><span class="fu-status ${overdue(r) ? "late" : status(r).replace(" ", "-")}">${overdue(r) ? "🚨 Overdue" : status(r) === "completed" ? "✅ Completed" : status(r) === "in progress" ? "🔄 In Progress" : "🟠 Open"}</span></td><td class="fu-observation">${esc(r.action_taken || "—")}</td><td><button type="button" class="fu-update" onclick="fuUpdate('${esc(r.id)}')">✏️ Update</button></td></tr>`).join("") || '<tr><td colspan="11" class="fu-empty">No follow-up records for this filter.</td></tr>';
  };

  window.fuNew = function () {
    if (!window.db || !org() || !window.currentUser?.id) { alert("Please sign in again before creating a follow-up activity."); return; }
    const modal = document.createElement("div");
    modal.className = "fu-modal";
    modal.innerHTML = `<form class="fu-dialog" id="fuForm"><div class="fu-dialog-head"><h2>➕ Create Follow-up Activity</h2><button type="button" class="fu-close" aria-label="Close" onclick="this.closest('.fu-modal').remove()">×</button></div><div class="fu-formgrid">
      <label>Date<input id="fuDate" type="date" value="${today()}" required></label>
      <label>Activity Type<select id="fuType" required><option value="">Select Type</option><option>Audit Finding</option><option>System Gap</option><option>Improvement</option><option>KPI Action</option><option>Training Action</option><option>Customer Action</option><option>Other</option></select></label>
      <label>Sub Class<input id="fuSub" required placeholder="e.g. Internal System Audit / Process Audit"></label>
      <label>Department<select id="fuDept" required onchange="fuResponsibility()"><option value="">Select Department</option>${depts.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join("")}</select></label>
      <label class="full">Observation / Improvement<textarea id="fuObs" required rows="3" placeholder="Enter observation or improvement requirement"></textarea></label>
      <label>Target Date<input id="fuTarget" type="date" required></label>
      <label>Responsibility<input id="fuResp" required placeholder="Department responsibility owner"></label>
      <label>Status<select id="fuStatus"><option>Open</option><option>In Progress</option><option>Completed</option></select></label>
    </div><div class="fu-actions"><button type="button" class="fu-cancel" onclick="this.closest('.fu-modal').remove()">Cancel</button><button type="submit" class="fu-save">💾 Save Follow-up</button></div></form>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      const btn = modal.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Saving…";
      const payload = { organization_id: org(), created_by: window.currentUser.id, created_date: $("fuDate").value, type: $("fuType").value, sub_class: $("fuSub").value.trim(), department: $("fuDept").value, observation: $("fuObs").value.trim(), target_date: $("fuTarget").value, responsibility_name: $("fuResp").value.trim(), status: $("fuStatus").value };
      const { error } = await window.db.from("followup_activities").insert(payload);
      if (error) { alert("Save failed: " + error.message); btn.disabled = false; btn.textContent = "💾 Save Follow-up"; return; }
      modal.remove(); await window.renderFollowups();
    });
  };

  window.fuResponsibility = function () {
    const d = depts.find(x => x.name === $("fuDept")?.value);
    if ($("fuResp")) $("fuResp").value = d?.responsibility_name || "";
  };

  window.fuUpdate = function (id) {
    const r = rows.find(x => String(x.id) === String(id)); if (!r) return;
    const modal = document.createElement("div"); modal.className = "fu-modal";
    modal.innerHTML = `<form class="fu-dialog fu-update-dialog"><div class="fu-dialog-head"><h2>📝 Follow-up Action Update</h2><button type="button" class="fu-close" onclick="this.closest('.fu-modal').remove()">×</button></div><div class="fu-summary"><b>${esc(r.observation)}</b><p>Department: ${esc(r.department)} · Target: ${date(r.target_date)}</p></div><label>Action Taken <em>* Mandatory</em><textarea id="fuAction" required minlength="2" rows="4" placeholder="Describe the action taken / progress">${esc(r.action_taken || "")}</textarea></label><label>Status<select id="fuUpdStatus"><option ${status(r) === "open" ? "selected" : ""}>Open</option><option ${status(r) === "in progress" ? "selected" : ""}>In Progress</option><option ${status(r) === "completed" ? "selected" : ""}>Completed</option></select></label><div class="fu-actions"><button type="button" class="fu-cancel" onclick="this.closest('.fu-modal').remove()">Cancel</button><button type="submit" class="fu-save">💾 Save Update</button></div></form>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const action = $("fuAction").value.trim(); if (!action) { $("fuAction").focus(); return; }
      const btn = modal.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Saving…";
      const { error } = await window.db.from("followup_activities").update({ action_taken: action, status: $("fuUpdStatus").value, updated_at: new Date().toISOString() }).eq("id", id).eq("organization_id", org());
      if (error) { alert("Update failed: " + error.message); btn.disabled = false; btn.textContent = "💾 Save Update"; return; }
      modal.remove(); await window.renderFollowups();
    });
  };

  window.fuExportExcel = function () {
    if (!window.XLSX) { alert("Excel export library is not loaded. Please refresh the page and try again."); return; }
    const type = $("fuDeptTypeFilter")?.value || "all";
    const filtered = filteredRows();
    const names = [...new Set([...depts.map(d => d.name), ...filtered.map(r => r.department)].filter(Boolean))].sort();
    const summary = names.map((name, i) => {
      const dept = depts.find(d => d.name === name), items = filtered.filter(r => r.department === name);
      const completed = items.filter(r => status(r) === "completed").length, total = items.length, open = total - completed;
      return { "S. No.": i + 1, Department: name, Responsibility: dept?.responsibility_name || items.find(r => r.responsibility_name)?.responsibility_name || "", "Total Points": total, "Open Points": open, "Completed Points": completed, "Completed %": total ? completed / total : 0, "Overdue Points": items.filter(overdue).length };
    });
    const register = filtered.map((r,i) => ({ "S. No.":i+1, Date:r.created_date || r.created_at || "", "Activity Type":r.type || "", "Sub Class":r.sub_class || "", Department:r.department || "", "Observation / Improvement":r.observation || "", "Target Date":r.target_date || "", Responsibility:r.responsibility_name || r.responsibility || "", Status:overdue(r)?"Overdue":r.status || "Open", "Action Taken":r.action_taken || "" }));
    const wb = XLSX.utils.book_new();
    const addStyled = (data, name, widths, percentCol) => {
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = widths.map(w => ({ wch:w }));
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
      for (let c=range.s.c;c<=range.e.c;c++) { const cell=ws[XLSX.utils.encode_cell({r:0,c})]; if(cell) cell.s={font:{bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"1E3A8A"}},alignment:{horizontal:"center",vertical:"center",wrapText:true},border:{top:{style:"thin",color:{rgb:"94A3B8"}},bottom:{style:"thin",color:{rgb:"94A3B8"}},left:{style:"thin",color:{rgb:"94A3B8"}},right:{style:"thin",color:{rgb:"94A3B8"}}}}; }
      for(let r=1;r<=range.e.r;r++) for(let c=range.s.c;c<=range.e.c;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(!cell)continue;cell.s={fill:{fgColor:{rgb:r%2?"F1F5F9":"FFFFFF"}},font:{color:{rgb:"1E293B"}},alignment:{vertical:"center",wrapText:true},border:{top:{style:"thin",color:{rgb:"CBD5E1"}},bottom:{style:"thin",color:{rgb:"CBD5E1"}},left:{style:"thin",color:{rgb:"CBD5E1"}},right:{style:"thin",color:{rgb:"CBD5E1"}}}};if(percentCol===c){cell.z="0%";const v=Number(cell.v||0);cell.s.fill={fgColor:{rgb:v>0.9?"DCFCE7":v>=0.51?"FEF3C7":"FEE2E2"}};cell.s.font={bold:true,color:{rgb:v>0.9?"166534":v>=0.51?"92400E":"991B1B"}};}}
      ws["!rows"]=[{hpt:30}]; XLSX.utils.book_append_sheet(wb,ws,name);
    };
    addStyled(summary,"Department Summary",[8,24,25,14,14,17,15,15],6);
    addStyled(register,"Follow-up Register",[8,14,20,25,22,48,14,25,16,48]);
    XLSX.writeFile(wb,`Followup_Activity_Complete_${today()}.xlsx`);
  };

  const style = document.createElement("style");
  style.textContent = `
    #followups{min-width:0;width:100%;box-sizing:border-box}#followups *{box-sizing:border-box}.fu-wrap{display:grid;gap:16px;min-width:0;width:100%}
    .fu-create-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 18px;background:#ecfdf5;border:2px solid #10b981;border-radius:12px;color:#065f46;font-weight:700}.fu-create-main{display:inline-flex!important;align-items:center;justify-content:center;background:#047857!important;color:#fff!important;border:2px solid #065f46!important;border-radius:9px;padding:12px 20px;font-size:15px;font-weight:800;cursor:pointer;visibility:visible!important;opacity:1!important;min-height:44px}.fu-create-main:hover{background:#065f46!important;color:#fff!important}
    .fu-hero{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding:20px;border-radius:16px;border:1px solid #93c5fd;background:linear-gradient(115deg,#12356b,#2563a6,#0f766e);color:#fff}.fu-hero h2{color:white;margin:5px 0}.fu-hero p{margin:0;color:#dbeafe}.fu-add,.fu-save{background:#0f766e!important;color:white!important;border:1px solid #0d9488!important;border-radius:8px;padding:10px 14px;cursor:pointer;font-weight:700}.fu-add-small{background:#1d4ed8;color:#fff;border:1px solid #1d4ed8;border-radius:7px;padding:8px 11px;cursor:pointer}.fu-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}.fu-kpi{min-width:0;padding:15px;border-radius:14px;border:1px solid #cbd5e1;box-shadow:0 5px 15px #0f172a12;display:grid;gap:8px;background:#fff}.fu-kpi b{font-size:28px}.fu-kpi.blue{background:#eff6ff;color:#1d4ed8}.fu-kpi.amber{background:#fffbeb;color:#92400e}.fu-kpi.purple{background:#f5f3ff;color:#6d28d9}.fu-kpi.red{background:#fef2f2;color:#991b1b}.fu-kpi.green{background:#f0fdf4;color:#166534}
    .fu-card{min-width:0;width:100%;padding:15px;border:1px solid #cbd5e1;border-radius:14px;background:#fff;box-shadow:0 5px 16px #0f172a0b}.fu-head{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.fu-head h3{margin:0;color:#17345e}.fu-filter-label,.fu-register-actions label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700}.fu-head select{max-width:230px;padding:8px;border:1px solid #94a3b8;border-radius:7px;background:white}.fu-register-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .fu-table-scroll{width:100%;max-width:100%;overflow-x:auto;overflow-y:visible;border:1px solid #cbd5e1;border-radius:9px;-webkit-overflow-scrolling:touch}.fu-table{border-collapse:collapse;width:100%;min-width:1050px;background:white}.fu-dept-table{min-width:850px}.fu-table th{position:sticky;top:0;background:#1e3a8a;color:#fff;border:1px solid #93a4bd;padding:10px 9px;text-align:left;white-space:nowrap;font-size:12px}.fu-table td{border:1px solid #cbd5e1;padding:9px;vertical-align:top;font-size:13px}.fu-table tr:nth-child(even){background:#f1f5f9}.fu-table tr:hover{background:#eff6ff}.fu-observation{min-width:190px;max-width:330px;white-space:pre-wrap;overflow-wrap:anywhere}.fu-count{display:inline-block;min-width:32px;text-align:center;padding:4px 8px;border-radius:7px;font-weight:800}.fu-count.open{background:#fff7ed;color:#c2410c}.fu-count.done{background:#dcfce7;color:#166534}.fu-count.late{background:#fee2e2;color:#b91c1c}.fu-count.clear{background:#f1f5f9;color:#475569}.fu-percent{display:grid;gap:5px;min-width:80px;font-weight:800}.fu-percent span{height:8px;border-radius:99px;background:#e2e8f0;overflow:hidden}.fu-percent i{display:block;height:100%;border-radius:99px}.fu-percent.good{color:#15803d}.fu-percent.good i{background:#16a34a}.fu-percent.mid{color:#b45309}.fu-percent.mid i{background:#f59e0b}.fu-percent.low{color:#b91c1c}.fu-percent.low i{background:#ef4444}.fu-status{font-weight:700;white-space:nowrap}.fu-status.late{color:#b91c1c}.fu-status.completed{color:#15803d}.fu-status.in-progress{color:#6d28d9}.fu-update{background:#dbeafe;border:1px solid #93c5fd;border-radius:7px;color:#1d4ed8;padding:7px 9px;white-space:nowrap;cursor:pointer}.fu-empty{text-align:center;color:#64748b;padding:18px!important}
    .fu-modal{position:fixed;inset:0;background:#0f172a99;z-index:99999;display:flex;align-items:center;justify-content:center;padding:clamp(8px,2vh,20px);overflow:auto}.fu-dialog{position:relative;width:min(760px,96vw);max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;background:#fff;border:1px solid #93c5fd;border-radius:16px;padding:clamp(14px,2vw,22px);box-shadow:0 20px 50px #0004;margin:auto}.fu-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:15px}.fu-dialog h2{margin:0;color:#17345e;font-size:clamp(18px,2vw,22px)}.fu-close{border:0;background:#e2e8f0;border-radius:50%;width:34px;height:34px;font-size:23px;line-height:1;cursor:pointer}.fu-formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.fu-dialog label{display:grid;gap:6px;font-weight:600;min-width:0}.fu-dialog input,.fu-dialog select,.fu-dialog textarea{padding:10px;border:1px solid #94a3b8;border-radius:8px;width:100%;max-width:100%;font:inherit;font-size:14px}.fu-dialog textarea{min-height:90px;resize:vertical}.fu-dialog .full{grid-column:1/-1}.fu-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap}.fu-cancel{padding:9px 14px;border:1px solid #94a3b8;border-radius:8px;background:#f8fafc;cursor:pointer}.fu-summary{background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px;margin-bottom:12px}.fu-summary p{margin:6px 0 0}.fu-update-dialog>label{margin:12px 0}.fu-error{border-color:#fca5a5;background:#fff1f2}
    .fu-export{background:#166534;color:#fff;border:1px solid #15803d;border-radius:7px;padding:8px 11px;cursor:pointer;font-weight:700}.fu-chart-wrap{width:100%;overflow-x:auto;overflow-y:hidden}.fu-chart-svg{display:block;width:100%;min-width:760px;height:auto;max-height:520px}.fu-chart-note{color:#64748b;font-size:12px}.fu-percent.good{color:#15803d}.fu-percent.mid{color:#b45309}.fu-percent.low{color:#b91c1c}
    @media(max-width:650px){.fu-formgrid{grid-template-columns:1fr}.fu-dialog .full{grid-column:auto}.fu-hero{padding:15px}.fu-head{align-items:flex-start}.fu-filter-label,.fu-register-actions label{align-items:flex-start;flex-direction:column}.fu-head select{max-width:100%}}
  `;
  document.head.appendChild(style);
})();
