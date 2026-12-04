const { createClient } = await import(
  "https://" + "cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"
);

if (!window.ERP_CONFIG?.SUPABASE_URL || !window.ERP_CONFIG?.SUPABASE_ANON_KEY) {
  document.body.innerHTML = '<div style="padding:30px;font-family:Arial"><h2>Configuration required</h2><p>Copy config.example.js to config.js and enter your Supabase URL and anon key.</p></div>';
  throw new Error("Missing ERP_CONFIG");
}

const supabase = createClient(window.ERP_CONFIG.SUPABASE_URL, window.ERP_CONFIG.SUPABASE_ANON_KEY);

// Secondary client so creating a new user never logs out the current Administrator
const tempAuthClient = createClient(
  window.ERP_CONFIG.SUPABASE_URL,
  window.ERP_CONFIG.SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const state = { user: null, profile: null, isAdmin: false, page: "dashboard", entering: false };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });
const today = () => new Date().toISOString().slice(0, 10);
const thisMonth = () => new Date().toISOString().slice(0, 7) + "-01";

async function init() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) await enter(session.user);
    else showLogin();
  } catch (err) {
    console.error("Init error:", err);
    showLogin();
  }

  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" && session?.user) await enter(session.user);
    else if (event === "SIGNED_OUT") showLogin();
  });
}

function showLogin() {
  state.user = null;
  state.profile = null;
  state.isAdmin = false;
  state.entering = false;
  if ($("#loginView")) $("#loginView").hidden = false;
  if ($("#erpView")) $("#erpView").hidden = true;
}

async function enter(user) {
  if (state.entering || (state.user?.id === user.id && !$("#erpView")?.hidden)) return;
  state.entering = true;

  try {
    state.user = user;
    if ($("#loginView")) $("#loginView").hidden = true;
    if ($("#erpView")) $("#erpView").hidden = false;
    if ($("#userBadge")) $("#userBadge").textContent = user.email || "User";
    if ($("#loginMsg")) $("#loginMsg").textContent = "";

    // Load profile & check if Main Administrator (SUPER_ADMIN / ERP_ADMIN)
    const [{ data: profile }, { data: userRoles }] = await Promise.all([
      supabase.from("profiles").select("id,full_name,email,is_active").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("roles(role_code)").eq("user_id", user.id)
    ]);

    if (profile) {
      state.profile = profile;
      if ($("#userBadge")) $("#userBadge").textContent = profile.full_name || user.email || "User";
    }
    const codes = (userRoles || []).map(r => r.roles?.role_code);
    state.isAdmin = codes.includes("SUPER_ADMIN") || codes.includes("ERP_ADMIN");

    loadPage("dashboard");
  } finally {
    state.entering = false;
  }
}

$("#loginForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  $("#loginMsg").textContent = "Signing in...";
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $("#email").value.trim(),
      password: $("#password").value
    });
    if (error) {
      $("#loginMsg").textContent = error.message;
      return;
    }
    if (data?.user) {
      $("#loginMsg").textContent = "Login successful. Loading ERP...";
      await enter(data.user);
    }
  } catch (err) {
    $("#loginMsg").textContent = err.message || "Unable to sign in.";
  }
});

if ($("#logoutBtn")) {
  $("#logoutBtn").onclick = async () => {
    await supabase.auth.signOut();
    showLogin();
  };
}
if ($("#menuBtn")) $("#menuBtn").onclick = () => $("#sidebar")?.classList.toggle("open");
document.querySelectorAll("[data-page]").forEach(b => (b.onclick = () => loadPage(b.dataset.page)));

async function loadPage(page) {
  state.page = page;
  $("#sidebar")?.classList.remove("open");
  const pages = {
    dashboard, customers, products, forecast, orders,
    production, daily, entry, stock, delivery,
    dispatch, approvals, reports, audit, admin
  };
  if (!pages[page]) {
    $("#content").innerHTML = `<div class="card"><h2>Page Not Found</h2><p>No handler for "${esc(page)}"</p></div>`;
    return;
  }
  $("#content").innerHTML = '<div class="card">Loading...</div>';
  try {
    await pages[page]();
  } catch (e) {
    $("#content").innerHTML = `<div class="card"><h2>Error</h2><p style="color:#b42318">${esc(e.message)}</p></div>`;
  }
}

function shell(title, sub = "", actionBtn = "") {
  return `<div class="page-head"><div><h1>${title}</h1><p class="muted">${sub}</p></div><div>${actionBtn}</div></div>`;
}

function table(rows, cols) {
  if (!rows?.length) return '<div class="empty">No records found.</div>';
  return `<div class="table-wrap"><table class="table"><thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c.render ? c.render(r) : esc(r[c.key])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

async function nextNo(seqCode, fallbackPrefix) {
  const { data, error } = await supabase.rpc("next_document_no", { p_sequence_code: seqCode });
  if (!error && data) return data;
  return `${fallbackPrefix}-${Date.now().toString().slice(-6)}`;
}

async function fetchOptions(tableName, labelFn, orderCol = "created_at") {
  const { data } = await supabase.from(tableName).select("*").order(orderCol, { ascending: true }).limit(200);
  return (data || []).map(r => `<option value="${r.id}">${esc(labelFn(r))}</option>`).join("");
}

function formStyle() {
  return `display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:12px`;
}
function field(label, inputHtml) {
  return `<label style="display:block;font-size:12px;font-weight:600;color:#33415c">${label}<div style="margin-top:4px">${inputHtml}</div></label>`;
}
const inp = `style="width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:7px"`;

// =========================================================
// REUSABLE EDIT MODAL & ADMIN DELETE HELPERS
// =========================================================
function adminDelBtn(tableName, id, reloadAction) {
  if (!state.isAdmin) return "";
  return `<button type="button" style="padding:4px 8px;background:#fee2e2;color:#b42318;border:1px solid #fca5a5;border-radius:6px;margin-left:4px" onclick="adminDeleteRow('${tableName}','${id}',${reloadAction})">Delete</button>`;
}

window.adminDeleteRow = async (tableName, id, reloadFn) => {
  if (!state.isAdmin) {
    alert("Only Main Administrator can delete records.");
    return;
  }
  if (!confirm(`Permanently delete this record from ${tableName}?`)) return;
  const { error } = await supabase.from(tableName).delete().eq("id", id);
  if (error) {
    alert("Cannot delete (record may be linked to existing transactions): " + error.message);
    return;
  }
  if (typeof reloadFn === "function") await reloadFn();
  else await loadPage(state.page);
};

function openEditModal(title, fieldsHtml, onSave) {
  let modal = $("#editModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "editModal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.55);display:grid;place-items:center;z-index:50;padding:16px";
    document.body.appendChild(modal);
  }
  modal.hidden = false;
  modal.innerHTML = `
    <div class="card" style="width:min(650px,95vw);max-height:90vh;overflow:auto">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0">${esc(title)}</h3>
        <button type="button" id="closeEditModal" style="border:0;background:transparent;font-size:20px">✕</button>
      </div>
      <form id="modalEditForm" style="${formStyle()}">
        ${fieldsHtml}
        <div style="grid-column:1/-1;display:flex;gap:10px;align-items:center;margin-top:8px">
          <button type="submit" class="primary" style="width:auto">Update Record</button>
          <button type="button" id="cancelEditModal" style="padding:10px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#fff">Cancel</button>
          <span id="modalMsg" class="msg"></span>
        </div>
      </form>
    </div>`;

  const close = () => (modal.hidden = true);
  $("#closeEditModal").onclick = close;
  $("#cancelEditModal").onclick = close;
  $("#modalEditForm").onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const err = await onSave(fd);
    if (err) $("#modalMsg").textContent = err;
    else close();
  };
}
