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
    if (subtitle) subtitle.textContent = "Administrator Console - Organization & User Control";
  } else {
    adminForm?.classList.add("hidden");
    userForm?.classList.remove("hidden");
    adminBtn?.classList.remove("active");
    userBtn?.classList.add("active");
    if (subtitle) subtitle.textContent = "Sign in with your User ID & Name or Email";
  }
}

async function initAuth() {
  try {
    if (!window.db) {
      if (el("loginMsg")) el("loginMsg").textContent = "Database client not initialized. Check index.html script order.";
      return;
    }

    const { data } = await db.auth.getSession();
    if (data?.session?.user) {
      const ok = await enterAdminConsole(data.session.user, true);
      if (ok) return;
    }

    const savedUserJson = sessionStorage.getItem("sp_user_session");
    if (savedUserJson) {
      const savedProfile = JSON.parse(savedUserJson);
      if (savedProfile?.id) {
        await enterUserWorkspace(savedProfile);
        return;
      }
    }
  } catch (err) {
    console.error("initAuth error:", err);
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

async function handleUserLogin(e) {
  if (e) e.preventDefault();
  const loginId = (el("uLoginId")?.value || "").trim();
  const identifier = (el("uLoginIdentifier")?.value || "").trim();
  const msg = el("loginMsg");

  if (!loginId || !identifier) {
    if (msg) msg.textContent = "Please enter both your User ID and Name or Email.";
    return;
  }

  if (msg) msg.textContent = "Verifying user credentials...";

  try {
    if (!window.db) {
      if (msg) msg.textContent = "Database not ready. Refresh the page.";
      return;
    }

    let matchedProfile = null;

    const { data: rpcData, error: rpcErr } = await db.rpc("login_custom_user", {
      p_login_id: loginId,
      p_identifier: identifier
    });

    if (!rpcErr && rpcData) {
      matchedProfile = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    } else {
      const { data: rows, error: qErr } = await db
        .from("profiles")
        .select("*, organizations(*)")
        .ilike("login_id", loginId)
        .eq("active", true);

      if (qErr) {
        if (msg) msg.textContent = "Error: " + qErr.message;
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
      if (msg) msg.textContent = "Invalid User ID or Name/Email, or your account is inactive.";
      return;
    }

    if (!matchedProfile.organization_id) {
      if (msg) msg.textContent = "Your account is not linked to an organization. Contact your Administrator.";
      return;
    }

    if (msg) msg.textContent = "";
    sessionStorage.setItem("sp_user_session", JSON.stringify(matchedProfile));
    await enterUserWorkspace(matchedProfile);
  } catch (err) {
    if (msg) msg.textContent = "Login error: " + (err.message || String(err));
  }
}

async function handleAdminLogin(e) {
  if (e) e.preventDefault();
  const rawId = (el("aLoginId")?.value || "").trim();
  const password = el("aLoginPassword")?.value || "";
  const msg = el("loginMsg");

  if (!rawId || !password) {
    if (msg) msg.textContent = "Administrator Email/ID and Password are required.";
    return;
  }

  if (msg) msg.textContent = "Signing in as Administrator...";

  try {
    if (!window.db) {
      if (msg) msg.textContent = "Database not ready. Refresh the page.";
      return;
    }

    let emailToUse = rawId;
    if (!rawId.includes("@")) {
      const { data: resolvedEmail, error: resErr } = await db.rpc("resolve_login_email", {
        p_company_login_name: "",
        p_login_id: rawId
      });
      if (resErr || !resolvedEmail) {
        if (msg) msg.textContent = "Please enter your full Administrator Email address.";
        return;
      }
      emailToUse = resolvedEmail;
    }

    const { data, error } = await db.auth.signInWithPassword({
      email: emailToUse,
      password
    });

    if (error || !data?.user) {
      if (msg) msg.textContent = error?.message || "Invalid email or password.";
      return;
    }

    const ok = await enterAdminConsole(data.user, false);
    if (!ok) {
      await db.auth.signOut();
      if (msg) msg.textContent = "This account does not have Administrator privileges.";
    } else if (msg) {
      msg.textContent = "";
    }
  } catch (err) {
    if (msg) msg.textContent = "Admin login error: " + (err.message || String(err));
  }
}

async function enterAdminConsole(authUser, isRestore = false) {
  let { data: prof } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", authUser.id)
    .maybeSingle();

  if (!prof) {
    const newProf = {
      id: authUser.id,
      email: authUser.email,
      full_name: authUser.email.split("@")[0],
      login_id: "administrator",
      role: "master",
      active: true
    };
    const { data: inserted } = await db
      .from("profiles")
      .insert(newProf)
      .select("*, organizations(*)")
      .maybeSingle();
    prof = inserted || newProf;
  }

  if (!["master", "organization_admin"].includes(prof.role)) {
    return false;
  }

  window.isAdminSession = true;
  window.adminProfile = prof;
  window.currentUser = authUser;
  window.currentProfile = prof;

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
    el("userBadge").innerHTML = `&#128737;&#65039; ${esc(prof.full_name || authUser.email)} | Administrator`;
  }

  const sidebar = el("sidebar");
  if (sidebar) {
    sidebar.innerHTML = "";
    sidebar.classList.add("hidden");
  }

  let adminSection = el("adminConsole");
  if (!adminSection) {
    const mainContent = document.querySelector("main.content") || document.querySelector(".layout") || el("appView");
    adminSection = document.createElement("section");
    adminSection.id = "adminConsole";
    adminSection.className = "page";
    mainContent.appendChild(adminSection);
  }

  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  adminSection.classList.remove("hidden");

  if (typeof renderAdminConsole === "function") {
    await renderAdminConsole();
  }
  return true;
}

async function enterUserWorkspace(profile, openedByAdmin = false) {
  window.currentProfile = profile;
  window.currentUser = { id: profile.id, email: profile.email || "" };

  el("loginView")?.classList.add("hidden");
  el("appView")?.classList.remove("hidden");

  if (openedByAdmin || window.isAdminSession) {
    el("backToAdminBtn")?.classList.remove("hidden");
  } else {
    el("backToAdminBtn")?.classList.add("hidden");
  }

  const orgName = profile.organizations?.name || profile.organization_name || "Organization";
  if (el("userBadge")) {
    el("userBadge").innerHTML = `&#128119; ${esc(profile.full_name || profile.login_id)} (${esc(profile.login_id)}) | ${esc(orgName)}`;
  }

  const sidebar = el("sidebar");
  if (sidebar) {
    sidebar.classList.remove("hidden");
    sidebar.innerHTML = `
      <button class="nav active" data-page="dashboard" onclick="loadPage('dashboard')">&#128202; Dashboard</button>
      <button class="nav" data-page="gantt" onclick="loadPage('gantt')">&#128197; Gantt Chart</button>
      <button class="nav" data-page="own" onclick="loadPage('own')">&#128221; My Own Activities</button>
      <button class="nav" data-page="assign" onclick="loadPage('assign')">&#128228; Assign Work</button>
      <button class="nav" data-page="assigned" onclick="loadPage('assigned')">&#128229; Assigned to Me</button>
      <button class="nav" data-page="byme" onclick="loadPage('byme')">&#128203; Assigned by Me</button>
      <button class="nav" data-page="clarifications" onclick="loadPage('clarifications')">&#128172; Clarifications</button>
      <button class="nav" data-page="reports" onclick="loadPage('reports')">&#128200; Summary Reports</button>
      <button class="nav" data-page="history" onclick="loadPage('history')">&#128220; Audit History</button>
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
