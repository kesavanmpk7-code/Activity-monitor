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
    if (subtitle) subtitle.textContent = "Sign in with your Company Login Name, User ID and password";
  }
}

async function initAuth() {
  try {
    if (!window.db) {
      if (el("loginMsg")) el("loginMsg").textContent = "Database client not initialized. Check index.html script order.";
      return;
    }

    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const authUser = sessionData?.session?.user;
    if (authUser) {
      const { data: profile, error } = await db
        .from("profiles")
        .select("*, organizations(*)")
        .eq("id", authUser.id)
        .maybeSingle();

      if (!error && profile && profile.active !== false &&
          profile.organizations?.active !== false) {
        const role = String(profile.role || "").toLowerCase();
        if (["master", "organization_admin"].includes(role)) {
          if (await enterAdminConsole(authUser, true)) return;
        } else {
          window.isAdminSession = false;
          await enterUserWorkspace(profile);
          return;
        }
      }
      await db.auth.signOut();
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

  const companyLoginName = (el("uCompanyLoginName")?.value || "").trim().toLowerCase();
  const loginId = (el("uLoginId")?.value || "").trim().toLowerCase();
  const password = el("uLoginPassword")?.value || "";
  const msg = el("loginMsg");

  if (!companyLoginName || !loginId || !password) {
    if (msg) msg.textContent = "Enter Company Login Name, User ID and Password.";
    return;
  }
  if (!window.db) {
    if (msg) msg.textContent = "Database not ready. Refresh the page.";
    return;
  }

  if (msg) msg.textContent = "Verifying organization and user...";
  try {
    // Resolve the registered Supabase Auth email using the organization slug
    // and User ID. The RPC must validate both values within the same organization.
    const { data: resolvedEmail, error: resolveError } = await db.rpc("resolve_login_email", {
      p_company_login_name: companyLoginName,
      p_login_id: loginId
    });

    if (resolveError || !resolvedEmail || typeof resolvedEmail !== "string") {
      if (msg) msg.textContent = "Company Login Name or User ID is invalid, or the account is not registered. Contact your Organization Administrator.";
      return;
    }

    if (msg) msg.textContent = "Signing in...";
    const { data: authData, error: authError } = await db.auth.signInWithPassword({
      email: resolvedEmail.trim().toLowerCase(),
      password
    });
    
    if (authError) {
  console.error("SUPABASE LOGIN ERROR:", authError);
  if (msg) msg.textContent = "Authentication error: " + authError.message;
  return;
    }

    if (authError) {
  console.error("SUPABASE LOGIN ERROR:", authError);
  if (msg) msg.textContent = "Authentication error: " + authError.message;
  return;
}

if (!authData?.user) {
  if (msg) msg.textContent = "No authenticated user returned.";
  return;
}

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("*, organizations(*)")
      .eq("id", authData.user.id)
      .maybeSingle();

    const organization = profile?.organizations;
    const valid =
      !profileError &&
      !!profile &&
      profile.active !== false &&
      String(profile.login_id || "").trim().toLowerCase() === loginId &&
      !!profile.organization_id &&
      !!organization &&
      organization.active !== false &&
      String(organization.login_name || "").trim().toLowerCase() === companyLoginName;

    if (!valid) {
      await db.auth.signOut();
      if (msg) msg.textContent = "Company, User ID or account status does not match. Contact your Organization Administrator.";
      return;
    }

    window.isAdminSession = false;
    window.adminProfile = null;
    if (msg) msg.textContent = "";
    await enterUserWorkspace(profile);
  } catch (err) {
    console.error("User login error:", err);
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

  if (!prof || prof.active === false) {
    toast("Administrator profile is missing or inactive. Contact the system administrator.");
    return false;
  }

  if (!["master", "organization_admin"].includes(String(prof.role || "").toLowerCase())) {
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
  if (window.db?.auth) await db.auth.signOut();
  showLogin();
  }
