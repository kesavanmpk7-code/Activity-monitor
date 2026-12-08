/* =========================================================
   STANDARD PLANNER - AUTHENTICATION & WORKSPACE ROUTING
   auth.js (Part 1 of 2)
   ========================================================= */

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
      if (el("loginMsg")) {
        el("loginMsg").textContent = "Database client not initialized. Check index.html script order.";
      }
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

      if (
        !error &&
        profile &&
        profile.active !== false &&
        profile.organizations?.active !== false
      ) {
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
    const { data: resolvedEmail, error: resolveError } = await db.rpc("resolve_login_email", {
      p_company_login_name: companyLoginName,
      p_login_id: loginId
    });

    if (resolveError || !resolvedEmail || typeof resolvedEmail !== "string") {
      if (msg) {
        msg.textContent = "Company Login Name or User ID is invalid, or the account is not registered. Contact your Organization Administrator.";
      }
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
      if (msg) {
        msg.textContent = "Company, User ID or account status does not match. Contact your Organization Administrator.";
      }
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
/* auth.js (Part 2 of 2) */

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
    if (typeof toast === "function") {
      toast("Administrator profile is missing or inactive. Contact the system administrator.");
    }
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
  if (typeof window.showTodayAgendaPopup === "function") await window.showTodayAgendaPopup();
  return true;
}

async function showOrganizationWelcome(profile) {
  const org = profile?.organizations || {};
  const orgName = String(org.name || profile?.organization_name || "Organization");
  const logo = typeof org.logo_data_url === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(org.logo_data_url)
    ? org.logo_data_url : "";
  const overlay = document.createElement("div");
  overlay.className = "sp-welcome-overlay";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-live", "polite");
  overlay.innerHTML = `
    <div class="sp-welcome-content">
      ${logo ? `<img class="sp-welcome-logo" src="${logo}" alt="${esc(orgName)} logo">` : ""}
      <div class="sp-welcome-name">${esc(orgName)}</div>
      <div class="sp-welcome-caption">Welcome</div>
      <div class="sp-welcome-loader"><span></span></div>
    </div>`;
  document.body.appendChild(overlay);
  await new Promise(resolve => setTimeout(resolve, 1900));
  overlay.classList.add("sp-welcome-exit");
  await new Promise(resolve => setTimeout(resolve, 350));
  overlay.remove();
}

async function enterUserWorkspace(profile, openedByAdmin = false) {
  window.currentProfile = profile;
  window.currentUser = { id: profile.id, email: profile.email || "" };
  // A fresh login must show the daily agenda popup again, even on the same day.
  window._todayAgendaShownForLogin = false;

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
    const navItems = [
      ["dashboard", "&#128202; Dashboard"],
      ["calendar", "&#128197; Calendar"],
      ["notesReminders", "&#128276; Notes & Reminders"],
      ["dailyDiary", "&#128221; Daily Diary"],
      ["own", "&#128221; My Own Activities"],
      ["assign", "&#128228; Assign Work"],
      ["assigned", "&#128229; Assigned to Me"],
      ["byme", "&#128203; Assigned by Me"],
      ["clarifications", "&#128172; Clarifications"],
      ["reports", "&#128200; Summary Reports"],
      ["history", "&#128220; Audit History"]
    ];
    sidebar.innerHTML = navItems
      .map(([pg, label], i) => `<button class="nav${i === 0 ? " active" : ""}" data-page="${pg}" onclick="loadPage('${pg}')">${label}</button>`)
      .join("");
  }

  await showOrganizationWelcome(profile);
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
