// Preserve the Supabase client initialized by config.js before this file loads.
if (typeof window.db === "undefined") window.db = null;
window.currentUser = null;
window.currentProfile = null;
window.currentPage = "dashboard";

function el(id) { return document.getElementById(id); }

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[m]));
}

function toast(msg) {
  const t = el("toast");
  if (!t) return;
  t.textContent = msg;
  t.style.display = "block";
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => (t.style.display = "none"), 3400);
}

function parseDisplayDate(v) {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
function fmtShortDate(v) {
  const d = parseDisplayDate(v);
  return d ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "2-digit" }).format(d).replace(/ /g, "-") : "-";
}
function fmtDate(v) {
  const d = parseDisplayDate(v);
  if (!d) return "";
  const date = fmtShortDate(d);
  return typeof v === "string" && /T|Z|\d{2}:\d{2}/.test(v)
    ? `${date} ${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d)}`
    : date;
}

function statusBadge(s) {
  const val = String(s || "");
  const map = {
    "Not Started": { cls: "badge-red", icon: "&#128308;" },
    "Acknowledged": { cls: "badge-blue", icon: "&#128064;" },
    "In Progress": { cls: "badge-yellow", icon: "&#128993;" },
    "On Hold": { cls: "badge-orange", icon: "&#9208;&#65039;" },
    "Completed – Awaiting Review": { cls: "badge-blue", icon: "&#128309;" },
    "Completed - Awaiting Review": { cls: "badge-blue", icon: "&#128309;" },
    "Closed/Approved": { cls: "badge-green", icon: "&#128994;" },
    "Critical": { cls: "badge-red", icon: "&#128680;" },
    "High": { cls: "badge-orange", icon: "&#128293;" },
    "Medium": { cls: "badge-yellow", icon: "&#9889;" },
    "Low": { cls: "badge-green", icon: "&#127793;" },
    "Open": { cls: "badge-yellow", icon: "&#128993;" },
    "Responded": { cls: "badge-blue", icon: "&#128172;" },
    "Closed": { cls: "badge-green", icon: "&#9989;" }
  };
  const b = map[val] || { cls: "badge-gray", icon: "&#127991;&#65039;" };
  return `<span class="badge ${b.cls}">${b.icon} ${esc(val)}</span>`;
}

function openDrawer(title, bodyHtml) {
  const drawer = el("activityDrawer");
  const backdrop = el("drawerBackdrop");
  if (drawer && backdrop) {
    if (el("drawerTitle")) el("drawerTitle").innerHTML = title;
    if (el("drawerBody")) el("drawerBody").innerHTML = bodyHtml;
    backdrop.classList.remove("hidden");
    drawer.classList.remove("hidden");
    return;
  }

  let modal = el("appDrawerModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "appDrawerModal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,0.55);display:flex;justify-content:center;align-items:center;z-index:9998;padding:16px;";
    document.body.appendChild(modal);
  }
  modal.classList.remove("hidden");
  modal.innerHTML = `
    <div class="card" style="width:min(760px,96vw);max-height:90vh;overflow-y:auto;margin:0;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:14px;">
        <h3 style="margin:0;">${title}</h3>
        <button type="button" onclick="closeDrawer()" style="border:none;background:transparent;font-size:1.2rem;cursor:pointer;">&#10005;</button>
      </div>
      <div>${bodyHtml}</div>
    </div>`;
}

function closeDrawer() {
  el("drawerBackdrop")?.classList.add("hidden");
  el("activityDrawer")?.classList.add("hidden");
  el("appDrawerModal")?.classList.add("hidden");
}

window.openDrawerModal = openDrawer;
window.closeDrawerModal = closeDrawer;

function filterDynamicTable(tableId, query) {
  const q = query.toLowerCase().trim();
  const rows = document.querySelectorAll(`#${tableId} tbody tr`);
  rows.forEach((tr) => {
    const text = tr.textContent.toLowerCase();
    tr.style.display = text.includes(q) ? "" : "none";
  });
}

function filterDynamicTableStatus(tableId, statusVal) {
  const rows = document.querySelectorAll(`#${tableId} tbody tr`);
  rows.forEach((tr) => {
    const rowStatus = tr.getAttribute("data-status") || "";
    tr.style.display = !statusVal || rowStatus === statusVal ? "" : "none";
  });
}

function sortDynamicTable(tableId, colIndex) {
  const table = el(tableId);
  if (!table) return;
  const tbody = table.querySelector("tbody");
  const rows = Array.from(tbody.querySelectorAll("tr"));
  const asc = table.getAttribute("data-sort-dir") !== "asc";
  table.setAttribute("data-sort-dir", asc ? "asc" : "desc");

  rows.sort((a, b) => {
    const aText = a.children[colIndex]?.textContent.trim() || "";
    const bText = b.children[colIndex]?.textContent.trim() || "";
    return asc ? aText.localeCompare(bText, undefined, { numeric: true }) : bText.localeCompare(aText, undefined, { numeric: true });
  });
  rows.forEach((r) => tbody.appendChild(r));
}

function exportTableCSV(tableId, filename = "export.csv") {
  const table = el(tableId);
  if (!table) return;
  const csv = Array.from(table.querySelectorAll("tr"))
    .filter((tr) => tr.style.display !== "none")
    .map((tr) =>
      Array.from(tr.querySelectorAll("th,td"))
        .slice(0, -1)
        .map((cell) => `"${cell.textContent.replace(/\s+/g, " ").trim().replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

async function logHistory(activityId, action, oldValue = "", newValue = "", remarks = "") {
  if (!activityId || !currentUser || !currentProfile?.organization_id) return;
  await db.from("activity_history").insert({
    activity_id: activityId,
    organization_id: currentProfile.organization_id,
    changed_by: currentUser.id,
    action,
    old_value: oldValue,
    new_value: newValue,
    remarks
  });
}

// Default employee visibility: activities they created, assigned, or are assigned to.
// Department membership alone does not expose another employee's personal activity.
// Master, Organization Admin and Manager retain organization oversight.
function activityVisibleToCurrentUser(row) {
  if (!row || !currentUser?.id || !currentProfile) return false;
  const role = String(currentProfile.role || "").toLowerCase();
  if (["master", "organization_admin", "manager"].includes(role)) return true;
  const uid = currentUser.id;
  const myDepartment = String(currentProfile.department || "").trim().toLowerCase();
  const rowDepartment = String(row.department || "").trim().toLowerCase();
  const departmentOnlyAssignment = !row.assigned_to && myDepartment && rowDepartment === myDepartment;
  return row.created_by === uid || row.assigned_by === uid || row.assigned_to === uid || departmentOnlyAssignment;
}
window.activityVisibleToCurrentUser = activityVisibleToCurrentUser;

async function usersForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data, error } = await db
    .from("profiles")
    .select("id,full_name,login_id,email,role,department,active")
    .eq("organization_id", currentProfile.organization_id)
    .eq("active", true)
    .order("full_name");
  if (error) throw error;
  return data || [];
}

function userOptions(users, selected = "") {
  return `<option value="">-- Select employee --</option>` +
    users.map((u) => `<option value="${u.id}" ${u.id === selected ? "selected" : ""}>${esc(u.full_name || u.login_id)} (${esc(u.login_id || "")})</option>`).join("");
}

async function activityTypesForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data, error } = await db
    .from("activity_types")
    .select("id,name,description,active")
    .eq("organization_id", currentProfile.organization_id)
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return data || [];
}

function activityTypeOptions(types, selected = "") {
  return `<option value="">-- Select category --</option>` +
    types.map((t) => `<option value="${esc(t.name)}" ${t.name === selected ? "selected" : ""}>${esc(t.name)}</option>`).join("");
}
