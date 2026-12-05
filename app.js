async function loadPage(page) {
  window.currentPage = page;

  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  const target = el(page);
  if (target) {
    target.classList.remove("hidden");
  }

  document.querySelectorAll("#sidebar .nav").forEach((btn) => {
    const isMatch =
      btn.dataset.page === page ||
      (btn.getAttribute("onclick") || "").includes(`'${page}'`);
    btn.classList.toggle("active", isMatch);
  });

  const routes = {
    adminConsole: typeof renderAdminConsole === "function" ? renderAdminConsole : null,
    dashboard: typeof renderDashboard === "function" ? renderDashboard : null,
    gantt: typeof renderGanttPage === "function" ? renderGanttPage : (typeof renderDashboard === "function" ? renderDashboard : null),
    own: typeof renderOwn === "function" ? renderOwn : null,
    assign: typeof renderAssign === "function" ? renderAssign : null,
    assigned: typeof renderAssigned === "function" ? renderAssigned : null,
    byme: typeof renderByMe === "function" ? renderByMe : null,
    clarifications: typeof renderClarifications === "function" ? renderClarifications : null,
    history: typeof renderHistory === "function" ? renderHistory : null,
    reports: typeof renderReports === "function" ? renderReports : null
  };

  const handler = routes[page];
  if (handler) {
    try {
      await handler();
    } catch (err) {
      console.error(`Error rendering "${page}":`, err);
      if (target) {
        target.innerHTML = `<div class="card">âš ï¸ ${esc(err.message || "Failed to load page")}</div>`;
      }
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const userForm = el("userLoginForm");
  if (userForm) {
    userForm.addEventListener("submit", handleUserLogin);
  }

  const adminForm = el("adminLoginForm");
  if (adminForm) {
    adminForm.addEventListener("submit", handleAdminLogin);
  }

  if (typeof initAuth === "function") {
    initAuth();
  }
});
