window.isAdminSession = false;
window.adminProfile = null;

function setLoginMode(mode) {
  const userForm = el("userLoginForm");
  const adminForm = el("adminLoginForm");
  const userBtn = el("switchUserBtn");
  const adminBtn = el("switchAdminBtn");
  const subtitle = el("loginSubtitle");
  const msg = el("loginMsg");

  if (msg) msg.textContent = "";

  if (mode === "admin") {
    userForm?.classList.add("hidden");
    adminForm?.classList.remove("hidden");
    userBtn?.classList.remove("active");
    adminBtn?.classList.add("active");
    if (subtitle) subtitle.textContent = "Administrator Console — Organization & User Control";
  } else {
    adminForm?.classList.add("hidden");
    userForm?.classList.remove("hidden");
    adminBtn?.classList.remove("active");
    userBtn?.classList.add("active");
    if (subtitle) subtitle.textContent = "Sign in with your User ID & Name or Email";
  }
}

async function initAuth() {
  // 1. Check if an Administrator session is active via Supabase Auth
  const { data } = await db.auth.getSession();
  if (data?.session?.user) {
    const ok = await enterAdminConsole(data.session.user, true);
    if (ok) return;
  }

  // 2. Check if a Passwordless User session is stored in sessionStorage
  const savedUserJson = sessionStorage.getItem("sp_user_session");
  if (savedUserJson) {
    try {
      const savedProfile = JSON.parse(savedUserJson);
      if (savedProfile?.id) {
        await enterUserWorkspace(savedProfile);
        return;
      }
    } catch (_e) {
      sessionStorage.removeItem("sp_user_session");
    }
  }

  showLogin();
}

function showLogin() {
  window.currentUser = null;
  window.currentProfile = null;
  window.isAdminSession = false;
  window.adminProfile = null;
  el("loginView")?.classList.remove("hidden");
  el("appView")?.classList.add("hidden");
  el("backToAdminBtn")?.classList.add("hidden");
}

// ==================== USER PASSWORDLESS LOGIN (User ID + Name or Email) ====================
async function handleUserLogin(e) {
  if (e) e.preventDefault();
  const loginId = (el("uLoginId")?.value || "").trim();
  const identifier = (el("uLoginIdentifier")?.value || "").trim();
  const msg = el("loginMsg");

  if (!loginId || !identifier) {
    if (msg) msg.textContent = "⚠️ Please enter both your User ID and Name or Email.";
    return;
  }

  if (msg) msg.textContent = "⏳ Verifying user credentials...";

  // Try custom RPC first if deployed, otherwise query profiles directly
  let matchedProfile = null;

  const { data: rpcData, error: rpcErr } = await db.rpc("login_custom_user", {
    p_login_id: loginId,
    p_identifier: identifier
  });

  if (!rpcErr && rpcData) {
    matchedProfile = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  } else {
    // Fallback lookup against profiles by login_id + (full_name OR email)
    const { data: rows, error: qErr } = await db
      .from("profiles")
      .select("*, organizations(*)")
      .ilike("login_id", loginId)
      .eq("active", true);

    if (qErr) {
      if (msg) msg.textContent = "⚠️ " + qErr.message;
      return;
    }

    const needle = identifier.toLowerCase();
    matchedProfile = (rows || []).find(
      (p) =>
        (p.full_name || "").trim().toLowerCase() === needle ||
        (p.email || "").trim().toLowerCase() === needle
    );
  }

  if (!matchedProfile || !matchedProfile.active) {
    if (msg) msg.textContent = "❌ Invalid User ID or Name/Email, or your account is inactive.";
    return;
  }

  if (!matchedProfile.organization_id) {
    if (msg) msg.textContent = "⚠️ Your account is not linked to an organization. Contact your Administrator.";
    return;
  }

  if (msg) msg.textContent = "";
  sessionStorage.setItem("sp_user_session", JSON.stringify(matchedProfile));
  await enterUserWorkspace(matchedProfile);
}

// ==================== ADMINISTRATOR LOGIN ====================
async function handleAdminLogin(e) {
  if (e) e.preventDefault();
  const rawId = (el("aLoginId")?.value || "").trim();
  const password = el("aLoginPassword")?.value || "";
  const msg = el("loginMsg");

  if (!rawId || !password) {
    if (msg) msg.textContent = "⚠️ Administrator ID/Email and Password are required.";
    return;
  }

  if (msg) msg.textContent = "⏳ Signing in as Administrator...";

  let emailToUse = rawId;
  if (!rawId.includes("@")) {
    const { data: resolvedEmail, error: resErr } = await db.rpc("resolve_login_email", {
      p_company_login_name: "",
      p_login_id: rawId
    });
    if (resErr || !resolvedEmail) {
      if (msg) msg.textContent = "❌ Invalid Administrator ID.";
      return;
    }
    emailToUse = resolvedEmail;
  }

  const { data, error } = await db.auth.signInWithPassword({
    email: emailToUse,
    password
  });

  if (error || !data?.user) {
    if (msg) msg.textContent = "❌ " + (error?.message || "Administrator authentication failed.");
    return;
  }

  const ok = await enterAdminConsole(data.user, false);
  if (!ok) {
    await db.auth.signOut();
    if (msg) msg.textContent = "⛔ This account does not have Administrator privileges.";
  } else if (msg) {
    msg.textContent = "";
  }
}

// ==================== PHASE 1: ADMINISTRATOR CONSOLE (Organizations & Users Only) ====================
async function enterAdminConsole(authUser, isRestore = false) {
  const { data: prof, error } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", authUser.id)
    .maybeSingle();

  // Allow master / organization_admin roles (or fallback if profile isn't seeded yet for primary admin)
  const role = prof?.role || "master";
  if (error || !["master", "organization_admin"].includes(role)) {
    return false;
  }

  window.isAdminSession = true;
  window.adminProfile = prof || { id: authUser.id, email: authUser.email, full_name: "Administrator", role: "master" };
  window.currentUser = authUser;
  window.currentProfile = window.adminProfile;

  // Check if admin was inspecting a specific user workspace before page reload
  const impersonatedUserJson = isRestore ? sessionStorage.getItem("sp_admin_viewing_user") : null;
  if (impersonatedUserJson) {
    try {
      const targetUser = JSON.parse(impersonatedUserJson);
      if (targetUser?.id) {
        await enterUserWorkspace(targetUser, true);
        return true;
      }
    } catch (_e) {
      sessionStorage.removeItem("sp_admin_viewing_user");
    }
  }

  sessionStorage.removeItem("sp_admin_viewing_user");
  el("loginView")?.classList.add("hidden");
  el("appView")?.classList.remove("hidden");
  el("backToAdminBtn")?.classList.add("hidden");

  if (el("userBadge")) {
    el("userBadge").textContent = `🛡️ ${window.adminProfile.full_name || authUser.email} | Administrator`;
  }

  // Hide sidebar in Administrator Organization-only phase so no extra modules appear
  const sidebar = el("sidebar");
  if (sidebar) {
    sidebar.innerHTML = "";
    sidebar.classList.add("hidden");
  }

  await loadPage("adminConsole");
  return true;
}

// ==================== PHASE 2: USER WORKSPACE (All Modules Loaded) ====================
async function enterUserWorkspace(profile, openedByAdmin = false) {
  window.currentProfile = profile;
  window.currentUser = { id: profile.id, email: profile.email || "" };

  el("loginView")?.classList.add("hidden");
  el("appView")?.classList.remove("hidden");

  // Show "Back to Admin Console" button if Administrator opened this user's workspace
  if (openedByAdmin || window.isAdminSession) {
    el("backToAdminBtn")?.classList.remove("hidden");
  } else {
    el("backToAdminBtn")?.classList.add("hidden");
  }

  const orgName = profile.organizations?.name || profile.organization_name || "Organization";
  if (el("userBadge")) {
    el("userBadge").textContent = `👷 ${profile.full_name || profile.login_id} (${profile.login_id}) | ${orgName}`;
  }

  // Populate full User Workspace modules ONLY when user is loaded
  const sidebar = el("sidebar");
  if (sidebar) {
    sidebar.classList.remove("hidden");
    sidebar.innerHTML = `
      <button class="nav active" data-page="dashboard" onclick="loadPage('dashboard')">📊 Dashboard</button>
      <button class="nav" data-page="gantt" onclick="loadPage('gantt')">📅 Gantt Chart</button>
      <button class="nav" data-page="own" onclick="loadPage('own')">📝 My Own Activities</button>
      <button class="nav" data-page="assign" onclick="loadPage('assign')">📤 Assign Work</button>
      <button class="nav" data-page="assigned" onclick="loadPage('assigned')">📥 Assigned to Me</button>
      <button class="nav" data-page="byme" onclick="loadPage('byme')">📋 Assigned by Me</button>
      <button class="nav" data-page="clarifications" onclick="loadPage('clarifications')">💬 Clarifications</button>
      <button class="nav" data-page="reports" onclick="loadPage('reports')">📈 Summary Reports</button>
      <button class="nav" data-page="history" onclick="loadPage('history')">📜 Audit History</button>
    `;
  }

  await loadPage("dashboard");
}

async function returnToAdminView() {
  sessionStorage.removeItem("sp_admin_viewing_user");
  if (window.adminProfile) {
    await enterAdminConsole({ id: window.adminProfile.id, email: window.adminProfile.email }, false);
  }
}

async function logout() {
  sessionStorage.removeItem("sp_user_session");
  sessionStorage.removeItem("sp_admin_viewing_user");
  if (window.isAdminSession) {
    await db.auth.signOut();
  }
  showLogin();
}
