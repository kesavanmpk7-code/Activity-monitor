window.db = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
window.currentUser = null;
window.currentProfile = null;
window.isAdminSession = false;
window.currentPage = "dashboard";

function el(id) { return document.getElementById(id); }
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}
function toast(msg) {
  const t = el("toast");
  if (!t) return;
  t.textContent = msg;
  t.style.display = "block";
  setTimeout(() => (t.style.display = "none"), 3200);
}
function fmtDate(v) { return v ? new Date(v).toLocaleString() : "-"; }
function fmtShortDate(v) { return v ? new Date(v).toLocaleDateString() : "-"; }
function toISODate(v) { return v ? new Date(v).toISOString().slice(0, 10) : ""; }

function statusBadge(s) {
  const val = String(s || "");
  const map = {
    "Not Started": { cls: "badge-red", icon: "🔴" },
    "Acknowledged": { cls: "badge-blue", icon: "👀" },
    "In Progress": { cls: "badge-yellow", icon: "🟡" },
    "Temp. Hold": { cls: "badge-orange", icon: "⏸️" },
    "On Hold": { cls: "badge-orange", icon: "⏸️" },
    "Completed – Awaiting Review": { cls: "badge-blue", icon: "🔵" },
    "Closed/Approved": { cls: "badge-green", icon: "🟢" },
    "Critical": { cls: "badge-red", icon: "🚨" },
    "High": { cls: "badge-orange", icon: "🔥" },
    "Medium": { cls: "badge-yellow", icon: "⚡" },
    "Low": { cls: "badge-green", icon: "🌱" },
    "Open": { cls: "badge-yellow", icon: "🟡" },
    "Responded": { cls: "badge-blue", icon: "💬" },
    "Closed": { cls: "badge-green", icon: "✅" }
  };
  const b = map[val] || { cls: "badge-gray", icon: "🏷️" };
  return `<span class="badge ${b.cls}">${b.icon} ${esc(val)}</span>`;
}

function openDrawer(title, bodyHtml) {
  el("drawerTitle").innerHTML = title;
  el("drawerBody").innerHTML = bodyHtml;
  el("drawerBackdrop").classList.remove("hidden");
  el("activityDrawer").classList.remove("hidden");
}

function closeDrawer() {
  el("drawerBackdrop").classList.add("hidden");
  el("activityDrawer").classList.add("hidden");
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

async function usersForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data, error } = await db
    .from("profiles")
    .select("id,full_name,email,login_id,role,department,active")
    .eq("organization_id", currentProfile.organization_id)
    .eq("active", true)
    .order("full_name");
  if (error) throw error;
  return data || [];
}

function userOptions(users, selected = "") {
  return `<option value="">👤 Select user</option>` + users.map((u) =>
    `<option value="${u.id}" ${u.id === selected ? "selected" : ""}>[${esc(u.login_id || "-")}] ${esc(u.full_name || u.email)}</option>`
  ).join("");
}

async function activityTypesForSelect() {
  if (!currentProfile?.organization_id) return [];
  const { data } = await db
    .from("activity_types")
    .select("id,name,active")
    .eq("organization_id", currentProfile.organization_id)
    .eq("active", true)
    .order("name");
  return data || [];
}

function activityTypeOptions(types, selected = "") {
  return `<option value="">📂 Select category</option>` + types.map((t) =>
    `<option value="${esc(t.name)}" ${t.name === selected ? "selected" : ""}>${esc(t.name)}</option>`
  ).join("");
}

// Reusable Dynamic Table Filter + Sort + CSV Export Helper
function filterDynamicTable(inputId, tbodyId) {
  const q = (el(inputId)?.value || "").toLowerCase().trim();
  const rows = el(tbodyId)?.querySelectorAll("tr") || [];
  rows.forEach((tr) => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? "" : "none";
  });
}

function sortDynamicTable(tableId, colIndex) {
  const tbl = el(tableId);
  if (!tbl) return;
  const tbody = tbl.querySelector("tbody");
  const rows = Array.from(tbody.querySelectorAll("tr"));
  const asc = tbl.dataset.sortDir !== "asc";
  tbl.dataset.sortDir = asc ? "asc" : "desc";
  rows.sort((a, b) => {
    const tA = (a.children[colIndex]?.innerText || "").trim().toLowerCase();
    const tB = (b.children[colIndex]?.innerText || "").trim().toLowerCase();
    return asc ? tA.localeCompare(tB, undefined, { numeric: true }) : tB.localeCompare(tA, undefined, { numeric: true });
  });
  rows.forEach((r) => tbody.appendChild(r));
}

function exportTableCSV(tableId, filename = "export.csv") {
  const tbl = el(tableId);
  if (!tbl) return;
  const lines = Array.from(tbl.querySelectorAll("tr"))
    .filter((r) => r.style.display !== "none")
    .map((r) =>
      Array.from(r.querySelectorAll("th,td"))
        .map((c) => `"${c.innerText.replace(/\s+/g, " ").trim().replace(/"/g, '""')}"`)
        .join(",")
    );
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}
