window.SUPABASE_URL = "https://fattbhfejlsjlrifnesb.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_qsTJfNpU2r-c0xQP7hM-0g_ao0dWY1p";

if (typeof supabase !== "undefined" && supabase.createClient) {
  window.db = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
} else {
  console.error("Supabase library failed to load before config.js");
}
