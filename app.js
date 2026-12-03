document.addEventListener("DOMContentLoaded",async()=>{
 db=supabase.createClient(SUPABASE_CONFIG.url,SUPABASE_CONFIG.anonKey);
 document.querySelectorAll(".nav").forEach(b=>b.addEventListener("click",()=>loadPage(b.dataset.page)));
 await initAuth();
});
async function loadPage(page){
 document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
 const p=el(page);if(!p)return;p.classList.remove("hidden");
 document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 const fn={dashboard:renderDashboard,own:renderOwn,assign:renderAssign,assigned:renderAssigned,byme:renderByMe,clarifications:renderClarifications,history:renderHistory,projects:renderProjects,calendar:renderCalendar,gantt:renderGantt,milestones:renderMilestones,meetings:renderMeetings,reports:renderReports,users:renderUsers,security:renderSecurity,settings:renderSettings}[page];
 if(fn)await fn();
}
