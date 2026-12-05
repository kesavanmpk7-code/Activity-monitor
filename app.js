async function loadPage(page) {
  window.currentPage = page;
  document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
  const target = el(page);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  const routes = {
    adminConsole: typeof renderAdminConsole === "function" ? renderAdminConsole : null,
    dashboard: typeof renderDashboard === "function" ? renderDashboard : null,
    gantt: typeof renderGantt === "function" ? renderGantt : null,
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
      console.error(err);
      if (target) target.innerHTML = `<div class="card">⚠️ ${esc(err.message)}</div>`;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  el("userLoginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    loginUser();
  });

  el("adminLoginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    loginAdmin();
  });

  initAuth();
});
