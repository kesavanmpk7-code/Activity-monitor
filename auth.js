async function initAuth() {
  const { data } = await db.auth.getSession();
  if (data.session) await loadUser(data.session.user);
  else showLogin();
  db.auth.onAuthStateChange(async (_e, s) => {
    if (s) await loadUser(s.user);
  });
}

async function loadUser(user) {
  currentUser = user;
  const { data, error } = await db
    .from("profiles")
    .select("*, organizations(*)")
    .eq("id", user.id)
    .single();

  if (error || (!data?.organization_id && data?.role !== "master")) {
    showLogin();
    el("loginMsg").textContent =
      "Your account is not assigned to an organization. Contact the organization administrator.";
    return;
  }

  // Allow Master Admin to persist an active switched organization across page reloads
  if (data.role === "master") {
    const savedOrgId = sessionStorage.getItem("master_active_org_id");
    if (savedOrgId && savedOrgId !== data.organization_id) {
      const { data: switchedOrg } = await db
        .from("organizations")
        .select("*")
        .eq("id", savedOrgId)
        .maybeSingle();
      if (switchedOrg) {
        data.organization_id = switchedOrg.id;
        data.organizations = switchedOrg;
      }
    }
  }

  currentProfile = data;
  el("loginView").classList.add("hidden");
  el("appView").classList.remove("hidden");

  // Show organization name ONLY if one is assigned/switched; otherwise show Kesavan | master
  const orgName = data.organizations?.name;
  el("userBadge").textContent = orgName
    ? `${data.full_name || user.email} | ${orgName} | ${data.role}`
    : `${data.full_name || user.email} | ${data.role}`;

  document
    .querySelectorAll(".manager")
    .forEach((x) =>
      x.classList.toggle(
        "hidden",
        !["master", "organization_admin", "manager"].includes(data.role)
      )
    );
  document
    .querySelectorAll(".orgadmin")
    .forEach((x) =>
      x.classList.toggle(
        "hidden",
        !["master", "organization_admin"].includes(data.role)
      )
    );

  loadPage("dashboard");
}

function showLogin() {
  el("loginView").classList.remove("hidden");
  el("appView").classList.add("hidden");
}

async function login() {
  const company = el("loginCompany").value.trim();
  const loginId = el("loginId").value.trim();
  const password = el("loginPassword").value;

  if (!loginId || !password) {
    el("loginMsg").textContent = "User ID and password are required.";
    return;
  }

  const isAdminLogin = loginId.toLowerCase() === "administrator";
  if (!company && !isAdminLogin) {
    el("loginMsg").textContent =
      "Company login name, User ID and password are required.";
    return;
  }

  const normalizedCompany = isAdminLogin
    ? ""
    : company.toLowerCase().replace(/\s+/g, "-");

  const { data: emailData, error: emailErr } = await db.rpc(
    "resolve_login_email",
    {
      p_company_login_name: normalizedCompany,
      p_login_id: loginId
    }
  );

  if (emailErr || !emailData) {
    el("loginMsg").textContent = isAdminLogin
      ? "Invalid Administrator User ID."
      : "Invalid Company Login Name or User ID.";
    return;
  }

  const { data, error } = await db.auth.signInWithPassword({
    email: emailData,
    password
  });

  if (error) {
    el("loginMsg").textContent = error.message;
    return;
  }

  const { data: p } = await db
    .from("profiles")
    .select("organization_id,active,role")
    .eq("id", data.user.id)
    .single();

  if (!p?.active || (!p?.organization_id && p?.role !== "master")) {
    await db.auth.signOut();
    el("loginMsg").textContent =
      "This user is inactive or not assigned to a company.";
    return;
  }

  sessionStorage.removeItem("master_active_org_id");
  await loadUser(data.user);
}

async function logout() {
  sessionStorage.removeItem("master_active_org_id");
  await db.auth.signOut();
  showLogin();
}

