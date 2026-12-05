let currentLoginMode = "user";

function switchLoginMode(mode) {
  currentLoginMode = mode === "admin" ? "admin" : "user";
  const isAdmin = currentLoginMode === "admin";

  const userBox = el("userLoginBox");
  const adminBox = el("adminLoginBox");
  const tabUser = el("tabUserBtn");
  const tabAdmin = el("tabAdminBtn");
  const title = el("loginTitle");
  const subtitle = el("loginSubtitle");
  const msg = el("loginMsg");

  if (userBox) userBox.classList.toggle("hidden", isAdmin);
  if (adminBox) adminBox.classList.toggle("hidden", !isAdmin);
  if (tabUser) tabUser.classList.toggle("active", !isAdmin);
  if (tabAdmin) tabAdmin.classList.toggle("active", isAdmin);
  if (msg) msg.textContent = "";

  if (title) {
    title.textContent = isAdmin ? "ðŸ›¡ï¸ Administrator Login" : "ðŸ‘¤ User Login";
  }
  if (subtitle) {
    subtitle.textContent = isAdmin
      ? "Manage organizations and assign user IDs"
      : "Sign in with your Administrator-defined User ID and Name or Email";
  }
}

async function initAuth() {
  // 1. Check for saved passwordless user session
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

  // 2. Check for active Supabase Administrator session
  const { data } = await db.auth.getSession();
  if (data?.session?.user) {
    await enterAdminPhase(data.session.user);
    return;
  }

  showLogin("user");

  db.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" && session?.user && !currentUser) {
      await enterAdminPhase(session.user);
    } else if (event === "SIGNED_OUT") {
      showLogin(currentLoginMode);
    }
  });
}

function showLogin(mode = "user") {
  currentUser = null;
  currentProfile = null;
  sessionStorage.removeItem("sp_user_session");
  sessionStorage.removeItem("master_active_org_id");

  if (el("loginView")) el("loginView").classList.remove("hidden");
  if (el("adminView")) el("adminView").classList.add("hidden");
  if (el("appView")) el("appView").classList.add("hidden");

  switchLoginMode(mode);
}

// =========================================================
// ADMINISTRATOR LOGIN & PHASE (Organizations & User IDs)
// =========================================================
async function loginAdmin() {
  const loginId = el("adminLoginId")?.value.trim();
  const password = el("adminPassword")?.value || "";
  const msg = el("loginMsg");

  if (!loginId || !password) {
    if (msg) msg.textContent = "âš ï¸ Administrator ID and password are required.";
    return;
  }

  if (msg) msg.textContent = "â³ Verifying Administrator...";

  let emailToUse = loginId.includes("@") ? loginId : "";

  if (!emailToUse) {
    const { data: resolvedEmail } = await db.rpc("resolve_login_email", {
      p_company_login_name: "",
      p_login_id: loginId
    });
    emailToUse = resolvedEmail || "";
  }

  if (!emailToUse) {
    if (msg) msg.textContent = "â›” Invalid Administrator ID.";
    return;
  }

  const { data, error } = await db.auth.signInWithPassword({
    email: emailToUse,
    password
  });

  if (error || !data?.user) {
    if (msg) msg.textContent = "â›” " + (error?.message || "Administrator login failed.");
    return;
  }

  await enterAdminPhase(data.user);
}

async function enterAdminPhase(authUser) {
  const { data: profile, error } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", authUser.id)
    .maybeSingle();

  if (error || !profile || !["master", "organization_admin"].includes(profile.role)) {
    await db.auth.signOut();
    if (el("loginMsg")) {
      el("loginMsg").textContent = "â›” This account does not have Administrator privileges.";
    }
    return;
  }

  currentUser = { id: profile.id, email: profile.email };
  currentProfile = profile;
  if (el("loginMsg")) el("loginMsg").textContent = "";

  // Hide Login & User Modules; Show ONLY Administrator Organization View
  if (el("loginView")) el("loginView").classList.add("hidden");
  if (el("appView")) el("appView").classList.add("hidden");
  if (el("adminView")) el("adminView").classList.remove("hidden");

  if (el("adminBadge")) {
    el("adminBadge").textContent = `ðŸ›¡ï¸ ${profile.full_name || "Administrator"} (${profile.role})`;
  }

  if (typeof renderAdminHome === "function") {
    await renderAdminHome();
  }
}

// =========================================================
// USER LOGIN & WORKSPACE (Passwordless: User ID + Name/Email)
// =========================================================
async function loginUser() {
  const companyRaw = el("loginCompany")?.value.trim() || "";
  const userIdRaw = el("loginUserId")?.value.trim() || "";
  const nameOrEmailRaw = el("loginUserNameOrEmail")?.value.trim() || "";
  const msg = el("loginMsg");

  if (!companyRaw || !userIdRaw || !nameOrEmailRaw) {
    if (msg) msg.textContent = "âš ï¸ Company Login Name, User ID, and Name or Email are required.";
    return;
  }

  if (msg) msg.textContent = "â³ Loading user workspace...";

  const companySlug = companyRaw.toLowerCase().replace(/\s+/g, "-");
  const normalizedUserId = userIdRaw.toLowerCase().replace(/\s+/g, "");
  const identifierLower = nameOrEmailRaw.toLowerCase();

  // 1. Find Organization by slug or display name
  const { data: org, error: orgErr } = await db
    .from("organizations")
    .select("*")
    .or(`login_name.eq.${companySlug},name.ilike.${companyRaw}`)
    .eq("active", true)
    .maybeSingle();

  if (orgErr || !org) {
    if (msg) msg.textContent = "â›” Organization not found or inactive.";
    return;
  }

  // 2. Find active user in that organization matching User ID + (Name OR Email)
  const { data: candidates, error: profErr } = await db
    .from("profiles")
    .select("*")
    .eq("organization_id", org.id)
    .ilike("login_id", normalizedUserId)
    .eq("active", true);

  if (profErr || !candidates?.length) {
    if (msg) msg.textContent = "â›” Invalid User ID for this organization.";
    return;
  }

  const matched = candidates.find(
    (u) =>
      (u.full_name || "").trim().toLowerCase() === identifierLower ||
      (u.email || "").trim().toLowerCase() === identifierLower
  );

  if (!matched) {
    if (msg) msg.textContent = "â›” User Name or Email ID does not match this User ID.";
    return;
  }

  matched.organizations = org;
  if (!matched.admin_id && org.created_by) {
    matched.admin_id = org.created_by;
  }

  sessionStorage.setItem("sp_user_session", JSON.stringify(matched));
  if (msg) msg.textContent = "";

  await enterUserWorkspace(matched);
}

async function enterUserWorkspace(profile) {
  currentUser = { id: profile.id, email: profile.email };
  currentProfile = profile;

  // Hide Login & Admin Views; Reveal User Modules ONLY now
  if (el("loginView")) el("loginView").classList.add("hidden");
  if (el("adminView")) el("adminView").classList.add("hidden");
  if (el("appView")) el("appView").classList.remove("hidden");

  const orgName = profile.organizations?.name || "";
  if (el("userBadge")) {
    el("userBadge").textContent = `${profile.full_name || profile.login_id} (${profile.login_id}) | ${orgName}`;
  }

  const isOrgAdmin = ["master", "organization_admin"].includes(profile.role);
  document.querySelectorAll(".orgadmin").forEach((x) => x.classList.toggle("hidden", !isOrgAdmin));

  const backBtn = el("backToAdminBtn");
  if (backBtn) {
    backBtn.classList.toggle("hidden", sessionStorage.getItem("admin_impersonating") !== "1");
  }

  if (typeof loadPage === "function") {
    await loadPage("dashboard");
  }
}

async function returnToAdminOrgs() {
  sessionStorage.removeItem("sp_user_session");
  sessionStorage.removeItem("admin_impersonating");
  const { data } = await db.auth.getSession();
  if (data?.session?.user) {
    await enterAdminPhase(data.session.user);
  } else {
    showLogin("admin");
  }
}

async function logout() {
  sessionStorage.removeItem("sp_user_session");
  sessionStorage.removeItem("admin_impersonating");
  sessionStorage.removeItem("master_active_org_id");
  await db.auth.signOut();
  showLogin(currentLoginMode);
}
