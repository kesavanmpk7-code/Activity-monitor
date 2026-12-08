/* Supabase client configuration. Loaded before common.js. */
window.SUPABASE_URL = "https://fattbhfejlsjlrifnesb.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_qsTJfNpU2r-c0xQP7hM-0g_ao0dWY1p";

(function initializeSupabase() {
  if (window.db && window.db.auth) return;
  if (typeof window.supabase !== "undefined" && window.supabase.createClient) {
    window.db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
    return;
  }
  console.error("Supabase library is unavailable. Check internet access and the CDN script in index.html.");
})();
