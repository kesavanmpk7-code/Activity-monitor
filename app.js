async function loadPage(page) {
  // Hide all page sections and show the requested one
  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  const target = el(page);
  if (target) {
    target.classList.remove("hidden");
  }

  // Highlight the active navigation item in the sidebar
  document.querySelectorAll(".nav").forEach((btn) => {
    const isMatch =
      btn.dataset.page === page ||
      (btn.getAttribute("onclick") || "").includes(`'${page}'`) ||
      (btn.getAttribute("onclick") || "").includes(`"${page}"`);
    btn.classList.toggle("active", isMatch);
  });

  // Route to the corresponding render function from the module scripts
  const routes = {
    dashboard: typeof renderDashboard === "function" ? renderDashboard : null,
    own: typeof renderOwn === "function" ? renderOwn : null,
    assign: typeof renderAssign === "function" ? renderAssign : null,
    assigned: typeof renderAssigned === "function" ? renderAssigned : null,
    byme: typeof renderByMe === "function" ? renderByMe : null,
    clarifications: typeof renderClarifications === "function" ? renderClarifications : null,
    history: typeof renderHistory === "function" ? renderHistory : null,
    reports: typeof renderReports === "function" ? renderReports : null,
    users: typeof renderUsers === "function" ? renderUsers : null,
    security: typeof renderSecurity === "function" ? renderSecurity : null,
    settings: typeof renderSettings === "function" ? renderSettings : null
  };

  const handler = routes[page];
  if (handler) {
    try {
      await handler();
    } catch (err) {
      console.error(`Error loading page "${page}":`, err);
      if (target) {
        target.innerHTML = `<div class="card">⚠️ ${esc(err.message || "Failed to load section")}</div>`;
      }
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Bind sidebar navigation buttons (supports both data-page attributes and inline onclick)
  document.querySelectorAll(".nav[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => loadPage(btn.dataset.page));
  });

  // Bind login form / button if not handled inline
  const loginForm = el("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (typeof login === "function") login();
    });
  }

  const loginBtn = el("loginBtn");
  if (loginBtn && !loginBtn.getAttribute("onclick")) {
    loginBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (typeof login === "function") login();
    });
  }

  // Allow pressing Enter inside login inputs to trigger login()
  ["loginCompany", "loginId", "loginPassword"].forEach((id) => {
    const input = el(id);
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (typeof login === "function") login();
        }
      });
    }
  });

  // Bind logout button if not handled inline
  const logoutBtn = el("logoutBtn");
  if (logoutBtn && !logoutBtn.getAttribute("onclick")) {
    logoutBtn.addEventListener("click", () => {
      if (typeof logout === "function") logout();
    });
  }

  // Start authentication check from auth.js
  if (typeof initAuth === "function") {
    initAuth();
  }
});
