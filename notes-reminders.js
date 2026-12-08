/* STANDARD PLANNER - NOTES & REMINDERS MODULE */
(function () {
  "use strict";

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const byId = id => document.getElementById(id);
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const fmtDate = value => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB");
  };
  const fmtDateTime = value => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-GB");
  };
  const notify = message => typeof toast === "function" ? toast(message) : alert(message);
  const canManage = row => {
    const role = String(window.currentProfile?.role || "").toLowerCase();
    return row?.created_by === window.currentUser?.id || ["master", "organization_admin", "manager"].includes(role);
  };

  window.setNotesReminderFilter = function (filter) {
    window._notesReminderFilter = filter || "all";
    renderNotesReminderTable();
  };

  window.setNotesReminderStatus = async function (id, status) {
    const row = (window._notesReminderRows || []).find(item => item.id === id);
    if (!row || !canManage(row)) { notify("You do not have permission to update this entry."); return; }
    const { data, error } = await db.from("calendar_notes").update({ status }).eq("id", id)
      .eq("organization_id", window.currentProfile.organization_id)
      .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").single();
    if (error) { notify("Unable to update status: " + error.message); return; }
    syncCalendarState(data);
    await window.renderNotesReminders();
  };

  function renderNotesReminderTable() {
    const box = byId("nrTableHost");
    if (!box) return;
    const rows = window._notesReminderRows || [];
    const filter = window._notesReminderFilter || "all";
    const dateFilter = window._notesReminderDateFilter || "";
    const typeFilter = window._notesReminderTypeFilter || "all";
    const filtered = rows.filter(row => (filter === "all" || String(row.status || "Open").toLowerCase() === filter) && (!dateFilter || String(row.note_date || "").slice(0,10) === dateFilter) && (typeFilter === "all" || String(row.entry_type || "Reminder").toLowerCase() === typeFilter.toLowerCase()));
    const count = rows.length;
    box.innerHTML = `
      <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0;">
        <h3 style="margin:0">Notes & Reminders Summary (${filtered.length} / ${count})</h3>
        <div class="row" style="gap:6px;flex-wrap:wrap;">
          <button type="button" class="${filter === "all" ? "primary" : ""}" onclick="setNotesReminderFilter('all')">All (${count})</button>
          <button type="button" class="${filter === "open" ? "primary" : ""}" onclick="setNotesReminderFilter('open')">Open (${rows.filter(r => String(r.status || "Open").toLowerCase() === "open").length})</button>
          <button type="button" class="${filter === "completed" ? "primary" : ""}" onclick="setNotesReminderFilter('completed')">Completed (${rows.filter(r => String(r.status || "Open").toLowerCase() === "completed").length})</button>
          <button type="button" onclick="renderNotesReminders()">Refresh</button>
        </div>
      </div>
      <div class="tablewrap"><table>
        <thead><tr><th>Date Created</th><th>Date</th><th>Type</th><th>Title</th><th>Notes / Reminder</th><th>Result / Update</th><th>Status</th><th>Last Updated</th><th>Actions</th></tr></thead>
        <tbody>${filtered.map(row => {
          const status = String(row.status || "Open").toLowerCase() === "completed" ? "Completed" : "Open";
          return `<tr>
            <td>${fmtDateTime(row.created_at)}</td><td>${fmtDate(row.note_date)}</td>
            <td>${esc(row.entry_type || "Reminder")}</td><td><strong>${esc(row.title)}</strong></td>
            <td style="min-width:180px;white-space:pre-wrap;">${esc(row.note || "—")}</td>
            <td style="min-width:180px;white-space:pre-wrap;">${esc(row.result || "—")}</td>
            <td><span class="badge ${status === "Completed" ? "badge-green" : "badge-blue"}">${status}</span></td>
            <td>${fmtDateTime(row.updated_at)}</td>
            <td>${canManage(row) ? `<div class="row" style="gap:5px;flex-wrap:wrap;"><button type="button" onclick="editNotesReminder('${esc(row.id)}')">Edit / Update</button><button type="button" onclick="setNotesReminderStatus('${esc(row.id)}','${status === "Completed" ? "Open" : "Completed"}')">Mark ${status === "Completed" ? "Open" : "Completed"}</button><button type="button" class="danger" onclick="deleteNotesReminder('${esc(row.id)}')">Delete</button></div>` : "—"}</td>
          </tr>`;
        }).join("") || '<tr><td colspan="9">No notes or reminders match this filter.</td></tr>'}</tbody>
      </table></div>`;
  }

  function syncCalendarState(row, deletedId) {
    const state = window._calendarState;
    if (!state) return;
    state.notes = state.notes || [];
    if (deletedId) {
      state.notes = state.notes.filter(item => item.id !== deletedId);
      return;
    }
    const index = state.notes.findIndex(item => item.id === row.id);
    if (index >= 0) state.notes[index] = row;
    else state.notes.push(row);
  }

  window.renderNotesReminders = async function () {
    const host = byId("notesReminders");
    if (!host) return;
    host.classList.remove("hidden");
    const profile = window.currentProfile;
    if (!window.db || !profile?.organization_id || !window.currentUser?.id) {
      host.innerHTML = '<div class="card">Session or database is not ready. Please sign in again.</div>';
      return;
    }

    host.innerHTML = '<div class="card">Loading Notes & Reminders…</div>';
    const { data, error } = await db.from("calendar_notes")
      .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by")
      .eq("organization_id", profile.organization_id)
      .order("note_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) {
      host.innerHTML = `<div class="card">Unable to load Notes & Reminders: ${esc(error.message)}</div>`;
      return;
    }

    window._notesReminderRows = data || [];
    host.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div><h2 style="margin:0">Notes & Reminders</h2><div class="muted">Create reminders, record notes and update the result. Changes are also shown in Calendar.</div>${window._notesReminderDateFilter ? `<div class="muted">Showing ${esc(window._notesReminderTypeFilter || "all")} entries for ${esc(window._notesReminderDateFilter)} <button type="button" onclick="window._notesReminderDateFilter='';window._notesReminderTypeFilter='all';renderNotesReminders()">Clear date filter</button></div>` : ""}</div>
          <button type="button" onclick="loadPage('calendar')">Open Calendar</button>
        </div>
      </div>
      <div class="card" id="nrFormCard">
        <h3 id="nrFormHeading">Add Note / Reminder</h3>
        <div class="formgrid">
          <div class="field"><label>Type*</label><select id="nrType"><option>Reminder</option><option>Note</option></select></div>
          <div class="field"><label>Date*</label><input id="nrDate" type="date" value="${todayKey()}"></div>
          <div class="field"><label>Title*</label><input id="nrTitle" maxlength="120" placeholder="Enter title"></div>
          <div class="field full"><label>Notes / Reminder</label><textarea id="nrNote" maxlength="1000" placeholder="Enter note or reminder details"></textarea></div>
          <div class="field full"><label>Result / Update (optional)</label><textarea id="nrResult" maxlength="2000" placeholder="Enter the result or latest update"></textarea></div>
          <div class="field"><label>Status*</label><select id="nrStatus"><option value="Open">Open</option><option value="Completed">Completed</option></select></div>
        </div>
        <div class="row" style="margin-top:10px;gap:8px;">
          <button class="primary" type="button" id="nrSaveButton" onclick="saveNotesReminder()">Save</button>
          <button type="button" onclick="resetNotesReminderForm()">Clear</button>
        </div>
        <div class="muted" style="margin-top:8px;font-size:12px;">Date Created is recorded automatically. The Date field is the scheduled / reminder date.</div>
      </div>
      <div class="card" id="nrTableHost"></div>`;
    window._notesReminderFilter = window._notesReminderFilter || "all";
    renderNotesReminderTable();
  };

  window.resetNotesReminderForm = function () {
    window._notesReminderEditingId = null;
    if (byId("nrType")) byId("nrType").value = "Reminder";
    if (byId("nrDate")) byId("nrDate").value = todayKey();
    if (byId("nrTitle")) byId("nrTitle").value = "";
    if (byId("nrNote")) byId("nrNote").value = "";
    if (byId("nrResult")) byId("nrResult").value = "";
    if (byId("nrStatus")) byId("nrStatus").value = "Open";
    if (byId("nrFormHeading")) byId("nrFormHeading").textContent = "Add Note / Reminder";
    if (byId("nrSaveButton")) byId("nrSaveButton").textContent = "Save";
  };

  window.editNotesReminder = function (id) {
    const row = (window._notesReminderRows || []).find(item => item.id === id);
    if (!row || !canManage(row)) return;
    window._notesReminderEditingId = id;
    byId("nrType").value = row.entry_type || "Reminder";
    byId("nrDate").value = row.note_date || todayKey();
    byId("nrTitle").value = row.title || "";
    byId("nrNote").value = row.note || "";
    byId("nrResult").value = row.result || "";
    byId("nrStatus").value = row.status || "Open";
    byId("nrFormHeading").textContent = "Update Note / Reminder";
    byId("nrSaveButton").textContent = "Save Update";
    byId("nrFormCard")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  window.saveNotesReminder = async function () {
    const profile = window.currentProfile;
    const user = window.currentUser;
    const date = byId("nrDate")?.value || "";
    const entryType = byId("nrType")?.value || "Reminder";
    const title = (byId("nrTitle")?.value || "").trim();
    const note = (byId("nrNote")?.value || "").trim();
    const result = (byId("nrResult")?.value || "").trim();
    const status = byId("nrStatus")?.value || "Open";
    if (!date || !title) { notify("Please enter a date and title."); return; }

    const payload = { note_date: date, entry_type: entryType, title, note, result, status };
    const editingId = window._notesReminderEditingId;
    let response;
    if (editingId) {
      const existing = (window._notesReminderRows || []).find(item => item.id === editingId);
      if (!existing || !canManage(existing)) { notify("You do not have permission to update this entry."); return; }
      response = await db.from("calendar_notes").update(payload).eq("id", editingId).eq("organization_id", profile.organization_id)
        .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").single();
    } else {
      response = await db.from("calendar_notes").insert({ ...payload, organization_id: profile.organization_id, created_by: user.id })
        .select("id,note_date,title,note,result,entry_type,status,created_at,updated_at,created_by").single();
    }
    if (response.error) { notify("Unable to save: " + response.error.message); return; }
    syncCalendarState(response.data);
    notify(editingId ? "Note / Reminder updated." : "Note / Reminder saved.");
    await window.renderNotesReminders();
  };

  window.deleteNotesReminder = async function (id) {
    const row = (window._notesReminderRows || []).find(item => item.id === id);
    if (!row || !canManage(row)) return;
    if (!confirm("Delete this note / reminder?")) return;
    const { error } = await db.from("calendar_notes").delete().eq("id", id).eq("organization_id", window.currentProfile.organization_id);
    if (error) { notify("Unable to delete: " + error.message); return; }
    syncCalendarState(null, id);
    notify("Note / Reminder deleted.");
    await window.renderNotesReminders();
  };
})();
