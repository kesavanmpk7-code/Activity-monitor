function setLoginMode(mode) {
  const isUser = mode === "user";
  el("userLoginForm").classList.toggle("hidden", !isUser);
  el("adminLoginForm").classList.toggle("hidden", isUser);
  el("switchUserBtn").classList.toggle("active", isUser);
  el("switchAdminBtn").classList.toggle("active", !isUser);
  el("loginSubtitle").textContent = isUser
    ? "Sign in with your User ID & Name or Email"
    : "Administrator Console — Create Organizations & Manage Users";
  el("loginMsg").textContent = "";
}

async function initAuth() {
  // 1. Check if a passwordless user session is active in sessionStorage
  const savedUserJson = sessionStorage.getItem("planner_user_session");
  if (savedUserJson) {
    try {
      const profile = JSON.parse(savedUserJson);
      await loadUserWorkspace(profile, sessionStorage.getItem("planner_admin_impersonating") === "1");
      return;
    } catch (_e) {
      sessionStorage.removeItem("planner_user_session");
    }
  }

  // 2. Otherwise check Supabase Auth for Administrator session
  const { data } = await db.auth.getSession();
  if (data?.session?.user) {
    await loadAdminWorkspace(data.session.user);
    return;
  }

  showLogin();
}

function showLogin() {
  currentUser = null;
  currentProfile = null;
  isAdminSession = false;
  el("loginView").classList.remove("hidden");
  el("appView").classList.add("hidden");
}

// USER LOGIN: User ID + Name or Mail ID (No password or verification required)
async function loginUser() {
  const loginId = el("uLoginId").value.trim();
  const identifier = el("uLoginIdentifier").value.trim();

  if (!loginId || !identifier) {
    el("loginMsg").textContent = "Please enter both User ID and Name or Mail ID.";
    return;
  }

  el("loginMsg").textContent = "Verifying user...";
  const { data, error } = await db.rpc("custom_user_login", {
    p_login_id: loginId,
    p_identifier: identifier
  });

  const profile = Array.isArray(data) ? data[0] : data;
  if (error || !profile) {
    el("loginMsg").textContent = "Invalid User ID or Name/Mail ID, or account is inactive.";
    return;
  }

  el("loginMsg").textContent = "";
  sessionStorage.removeItem("planner_admin_impersonating");
  sessionStorage.setItem("planner_user_session", JSON.stringify(profile));
  await loadUserWorkspace(profile, false);
}

// ADMINISTRATOR LOGIN: Opens directly into Organization & User Creation Console
async function loginAdmin() {
  const loginId = el("aLoginId").value.trim();
  const password = el("aLoginPassword").value;

  if (!loginId || !password) {
    el("loginMsg").textContent = "Administrator ID and Password are required.";
    return;
  }

  el("loginMsg").textContent = "Signing in as Administrator...";
  let emailToUse = loginId;

  if (!loginId.includes("@")) {
    const { data: resolved } = await db.rpc("resolve_login_email", {
      p_company_login_name: "",
      p_login_id: loginId
    });
    if (resolved) emailToUse = resolved;
  }

  const { data, error } = await db.auth.signInWithPassword({
    email: emailToUse,
    password
  });

  if (error || !data?.user) {
    el("loginMsg").textContent = error?.message || "Invalid Administrator credentials.";
    return;
  }

  el("loginMsg").textContent = "";
  sessionStorage.removeItem("planner_user_session");
  sessionStorage.removeItem("planner_admin_impersonating");
  await loadAdminWorkspace(data.user);
}

// LOAD ADMINISTRATOR WORKSPACE (Only Organization & User Management, no activity modules)
async function loadAdminWorkspace(authUser) {
  const { data: adminProf } = await db
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  isAdminSession = true;
  currentUser = authUser;
  currentProfile = adminProf || { id: authUser.id, full_name: "Administrator", role: "master" };

  el("loginView").classList.add("hidden");
  el("appView").classList.remove("hidden");
  el("backToAdminBtn").classList.add("hidden");
  el("userBadge").textContent = `🛡️ ${currentProfile.full_name || "Administrator"} (Admin Console)`;

  // Sidebar shows ONLY Administrator Organization Console
  el("sidebar").innerHTML = `
    <button class="nav active" data-page="adminConsole" onclick="loadPage('adminConsole')">🏢 Organizations &amp; Users</button>
  `;

  loadPage("adminConsole");
}

// LOAD USER WORKSPACE (All Activity, Gantt, Clarification, History & Report modules unlocked)
async function loadUserWorkspace(profile, fromAdmin = false) {
  const { data: org } = profile.organization_id
    ? await db.from("organizations").select("*").eq("id", profile.organization_id).maybeSingle()
    : { data: null };

  currentUser = { id: profile.id, email: profile.email };
  currentProfile = { ...profile, organizations: org };

  el("loginView").classList.add("hidden");
  el("appView").classList.remove("hidden");
  el("backToAdminBtn").classList.toggle("hidden", !fromAdmin);

  const orgLabel = org?.name ? ` | ${org.name}` : "";
  el("userBadge").textContent = `👷 [${profile.login_id}] ${profile.full_name || profile.email}${orgLabel}`;

  // Full User Sidebar Modules
  el("sidebar").innerHTML = `
    <button class="nav" data-page="dashboard" onclick="loadPage('dashboard')">📊 Dashboard</button>
    <button class="nav" data-page="gantt" onclick="loadPage('gantt')">📅 Gantt Timeline</button>
    <button class="nav" data-page="own" onclick="loadPage('own')">📝 My Own Activities</button>
    <button class="nav" data-page="assign" onclick="loadPage('assign')">📤 Assign Work</button>
    <button class="nav" data-page="assigned" onclick="loadPage('assigned')">📥 Assigned to Me</button>
    <button class="nav" data-page="byme" onclick="loadPage('byme')">📋 Assigned by Me</button>
    <button class="nav" data-page="clarifications" onclick="loadPage('clarifications')">💬 Clarifications</button>
    <button class="nav" data-page="history" onclick="loadPage('history')">🕒 Activity History</button>
    <button class="nav" data-page="reports" onclick="loadPage('reports')">📈 Summary Report</button>
  `;

  loadPage("dashboard");
}

async function returnToAdminView() {
  sessionStorage.removeItem("planner_user_session");
  sessionStorage.removeItem("planner_admin_impersonating");
  const { data } = await db.auth.getSession();
  if (data?.session?.user) {
    await loadAdminWorkspace(data.session.user);
  } else {
    showLogin();
  }
}

async function logout() {
  sessionStorage.removeItem("planner_user_session");
  sessionStorage.removeItem("planner_admin_impersonating");
  await db.auth.signOut();
  showLogin();
}
