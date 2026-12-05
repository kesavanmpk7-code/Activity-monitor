async function renderSecurity() {
  const secEl = el("security");
  if (!secEl) return;

  const isAdminSession =
    currentProfile?.role === "master" ||
    window._isAdminSession === true ||
    sessionStorage.getItem("admin_session") === "true";

  if (!isAdminSession) {
    secEl.innerHTML = `
      <h2>ðŸ›¡ï¸ Account & Security</h2>
      <div class="card">
        <h3>ðŸ‘¤ Passwordless Workspace Access</h3>
        <p class="muted">Your account is configured for quick workspace login using your <b>Company Login Name</b>, <b>User ID</b>, and <b>Name / Email</b> (no password or PIN required).</p>
        <p class="small" style="margin-top:8px;">If you need your User ID or access updated, please contact your Organization Administrator.</p>
      </div>`;
    return;
  }

  secEl.innerHTML = `
    <h2>ðŸ›¡ï¸ Administrator Security</h2>
    <div class="card">
      <h3>ðŸ”‘ Change Administrator Password</h3>
      <p class="muted">Update your Administrator login password below (minimum 8 characters).</p><br>
      <div class="formgrid">
        <div class="field">
          <label>New Password*</label>
          <input id="newPass" type="password" placeholder="Enter new password (min 8 chars)" />
        </div>
        <div class="field">
          <label>Confirm New Password*</label>
          <input id="confirmPass" type="password" placeholder="Re-enter new password" />
        </div>
      </div><br>
      <button class="primary" onclick="changePassword()">ðŸ’¾ Update Password</button>
    </div>`;
}

async function changePassword() {
  const p = el("newPass")?.value || "";
  const c = el("confirmPass")?.value || "";

  if (p.length < 8) {
    toast("âš ï¸ Password must be at least 8 characters");
    return;
  }
  if (p !== c) {
    toast("âš ï¸ Passwords do not match");
    return;
  }

  const { error } = await db.auth.updateUser({ password: p });
  if (error) {
    toast("âš ï¸ " + error.message);
  } else {
    if (el("newPass")) el("newPass").value = "";
    if (el("confirmPass")) el("confirmPass").value = "";
    toast("âœ… Administrator password updated successfully");
  }
}
