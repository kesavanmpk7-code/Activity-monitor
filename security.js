async function renderSecurity(){
 el("security").innerHTML=`<h2>Password & Security</h2><div class="card"><h3>Change My Password</h3><div class="field"><input id="newPass" type="password" placeholder="New password"></div><br><button class="primary" onclick="changePassword()">Change Password</button><p class="muted">Passwords are handled by Supabase Auth. Master users cannot view employee passwords.</p></div>`;
}
async function changePassword(){const p=el("newPass").value;if(p.length<8){toast("Use at least 8 characters");return}const {error}=await db.auth.updateUser({password:p});if(error)toast(error.message);else toast("Password changed")}
