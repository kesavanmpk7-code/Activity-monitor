async function openUpdate(id){
 const {data:r,error}=await db.from("activities").select("*").eq("id",id).single();
 if(error){toast(error.message);return}
 const canUpdate=r.assigned_to===currentUser.id||r.assigned_by===currentUser.id||r.created_by===currentUser.id||["master","organization_admin","manager"].includes(currentProfile.role);
 if(!canUpdate){toast("You are not authorized");return}
 document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));el("assigned").classList.remove("hidden");
 el("assignedDetail").innerHTML=`<div class="card"><h3>${esc(r.activity_id)} - ${esc(r.title)}</h3>
 <p><b>Original assignment:</b> ${esc(r.description)}</p>
 <div class="formgrid">
 <div class="field"><label>Status</label><select id="u_status">${["Not Started","Acknowledged","In Progress","On Hold","Completed – Awaiting Review","Closed/Approved"].map(x=>`<option ${x===r.status?"selected":""}>${x}</option>`).join("")}</select></div>
 <div class="field"><label>Progress %</label><input id="u_progress" type="number" min="0" max="100" value="${r.progress||0}"></div>
 <div class="field"><label>Actual Hours</label><input id="u_hours" type="number" min="0" step=".25" value="${r.actual_hours||0}"></div>
 <div class="field"><label>Actual Completion</label><input id="u_complete" type="datetime-local"></div>
 <div class="field full"><label>Action Taken</label><textarea id="u_action"></textarea></div>
 <div class="field full"><label>Remarks</label><textarea id="u_rem"></textarea></div>
 <div class="field full"><label>Support Required</label><textarea id="u_support"></textarea></div>
 <div class="field full"><label>Evidence URL (optional)</label><input id="u_evidence" placeholder="https://..."></div>
 </div><br>
 <button class="primary" onclick="saveUpdate('${id}')">Save Update</button>
 <button onclick="loadPage('clarifications')">Raise / View Clarification</button>
 </div>`;
}
async function saveUpdate(id){
 const {data:old}=await db.from("activities").select("*").eq("id",id).single();
 const status=el("u_status").value,progress=Number(el("u_progress").value||0);
 const patch={status,progress,actual_hours:Number(el("u_hours").value||0),actual_completion:el("u_complete").value||null,
 action_taken:el("u_action").value,remarks:el("u_rem").value,support_required:el("u_support").value,evidence_url:el("u_evidence").value};
 const {data,error}=await db.from("activities").update(patch).eq("id",id).select().single();
 if(error){toast(error.message);return}
 await logHistory(id,"Progress/Status Update",JSON.stringify({status:old.status,progress:old.progress}),JSON.stringify({status,progress}),patch.remarks);
 toast("Update saved");loadPage("assigned");
}
