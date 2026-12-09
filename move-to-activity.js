/* Safe source-to-activity transfer. Source is deleted only after the activity insert succeeds. */
(function(){
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.moveSourceToActivity=async function(source,id){
    const db=window.db,p=window.currentProfile,u=window.currentUser;
    if(!db||!p?.organization_id||!u?.id){alert('Please sign in again.');return;}
    let row,table,ownerFilter;
    if(source==='diary'){
      row=(window._diaryRows||[]).find(x=>x.id===id);
      table='daily_diary'; ownerFilter={column:'user_id',value:u.id};
    }else{
      row=(window._notesReminderRows||[]).find(x=>x.id===id);
      table='calendar_notes'; ownerFilter={column:'created_by',value:u.id};
    }
    if(!row){alert('Source entry not found. Refresh and try again.');return;}
    const {data:types,error:typeErr}=await db.from('activity_types').select('name').eq('organization_id',p.organization_id).eq('active',true).order('name');
    if(typeErr||!types?.length){alert('No active Activity Type found. Ask the administrator to configure Activity Types.');return;}
    const typeList=types.map((x,i)=>`${i+1}. ${x.name}`).join('\n');
    const choice=prompt(`Select Activity Type by number:\n${typeList}`,'1');
    if(choice===null)return;
    const activityType=types[Number(choice)-1]?.name;
    if(!activityType){alert('Invalid Activity Type selection.');return;}
    const mode=prompt('Enter 1 for My Own Activity, or 2 for Assigned by Me.','1');
    if(mode===null)return;
    if(!['1','2'].includes(mode)){alert('Choose 1 or 2.');return;}
    let assignedTo=u.id;
    if(mode==='2'){
      const {data:people,error}=await db.from('profiles').select('id,full_name,department').eq('organization_id',p.organization_id).eq('active',true).order('full_name');
      if(error||!people?.length){alert('Unable to load active employees for assignment.');return;}
      const options=people.filter(x=>x.id!==u.id);
      if(!options.length){alert('No other active employee is available for assignment.');return;}
      const person=prompt(`Select assignee by number:\n${options.map((x,i)=>`${i+1}. ${x.full_name||x.id}${x.department?` (${x.department})`:''}`).join('\n')}`,'1');
      if(person===null)return;
      assignedTo=options[Number(person)-1]?.id;
      if(!assignedTo){alert('Invalid employee selection.');return;}
    }
    const title=String(row.title||row.content||row.note||'').trim().slice(0,200);
    const description=[row.content||row.note||'',row.action_taken?`Action Taken: ${row.action_taken}`:'',row.remarks?`Remarks: ${row.remarks}`:'',row.result?`Result: ${row.result}`:''].filter(Boolean).join('\n\n');
    const sourceDate=row.diary_date||row.note_date||new Date().toISOString().slice(0,10);
    const target=new Date(`${sourceDate}T17:00:00`); if(Number.isNaN(target.getTime()))target.setDate(target.getDate()+7); else target.setDate(target.getDate()+7);
    const {data:activity,error:insertErr}=await db.from('activities').insert({
      organization_id:p.organization_id,title:title||'Transferred Entry',description,activity_type:activityType,
      department:p.department||null,created_by:u.id,assigned_by:u.id,assigned_to:assignedTo,
      planned_start:new Date().toISOString(),target_completion:target.toISOString(),priority:'Medium',planned_hours:0,
      dependencies:'',instructions:'Transferred from '+(source==='diary'?'Daily Diary':(row.entry_type||'Notes / Reminders')),
      status:'Not Started',progress:0,remarks:description
    }).select('id').single();
    if(insertErr){alert('Activity creation failed. Source entry was kept. '+insertErr.message);return;}
    const {error:deleteErr}=await db.from(table).delete().eq('id',id).eq('organization_id',p.organization_id).eq(ownerFilter.column,ownerFilter.value);
    if(deleteErr){alert(`Activity created (${activity.id}), but source deletion failed. Do not move it again; refresh and contact the administrator. ${deleteErr.message}`);return;}
    alert('Entry moved successfully. The source entry has been removed.');
    if(source==='diary'&&typeof window.renderDailyDiary==='function')await window.renderDailyDiary();
    if(source!=='diary'&&typeof window.renderNotesReminders==='function')await window.renderNotesReminders();
  };
})();
