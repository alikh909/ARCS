import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('CS ARCS tutoring workflow and access controls', async (t) => {
  const directory = mkdtempSync(join(tmpdir(),'arcs-test-'));
  Object.assign(process.env, {
    DATABASE_PATH:join(directory,'test.sqlite'), SEED_DEMO:'1', ENABLE_ATTENDANCE_SIMULATION:'1',
    NODE_ENV:'test', ACTIVE_TASK_LIMIT:'2',
  });
  const { app } = await import('../server.mjs');
  const { db, run, one } = await import('../database/db.mjs');
  const server = app.listen(0,'127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(directory,{ recursive:true, force:true });
  });
  await once(server,'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(path, { cookie, body, status = 200 } = {}) {
    const headers = cookie ? {cookie} : {};
    if (body && !(body instanceof FormData)) headers['Content-Type']='application/json';
    const response = await fetch(base+path, {headers, method:body?'POST':'GET',body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
    assert.equal(response.status,status,path+' '+(status===response.status?'':await response.text()));
    return response;
  }
  const json = async (...args) => (await request(...args)).json();
  async function login(role, name=role) {
    const response = await request('/auth/login',{body:{email:name+'@ku.example',password:'ArcsDemo2026!',role}});
    assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const tomorrow = new Date(Date.now()+86400000+10800000).toISOString().slice(0,10);
  const future = new Date(Date.now()+3*86400000+10800000).toISOString().slice(0,10);
  const schedule = {date:future,time:'12:00',roomId:2};
  const junior = await login('junior');
  const otherJunior = await login('junior','junior2');
  const senior = await login('senior');
  const anotherSenior = await login('senior','senior3');
  const faculty = await login('faculty');
  const otherFaculty = await login('faculty','faculty2');
  const input = {courseId:1,topic:'Recursive base cases',description:'I tried stepping through the trace but cannot spot the missing base case.'};
  let high, normal, rejectRequest, sessionId;

  await t.test('Local sign-in accepts arbitrary credentials for each seeded demo role', async () => {
    for (const role of ['junior', 'senior', 'faculty']) {
      const response = await request('/auth/login',{body:{role,email:'visitor@example.com',password:'any-password'}});
      const cookie = response.headers.get('set-cookie').split(';')[0];
      assert.equal((await json('/auth/me',{cookie})).role,role);
    }
    await request('/auth/login',{body:{role:'admin',email:'visitor@example.com',password:'any-password'},status:401});
    await request('/auth/login',{body:{role:'junior',email:'visitor@example.com',password:''},status:400});
  });

  await t.test('UC-02 validates input and persists priority and ownership', async () => {
    await request('/junior/requests',{status:401});
    for (const change of [{topic:'   '},{description:''},{courseId:999},{examDate:'2026-02-31'}]) {
      await request('/junior/requests',{cookie:junior,body:{...input,...change},status:400});
    }
    high = await json('/junior/requests',{cookie:junior,body:{...input,examDate:tomorrow},status:201});
    normal = await json('/junior/requests',{cookie:junior,body:{...input,topic:'Trace a recursive call'},status:201});
    rejectRequest = await json('/junior/requests',{cookie:junior,body:{...input,topic:'Recursion worksheet'},status:201});
    assert.equal(high.priority,'High');
    assert.equal(normal.priority,'Normal');
    const refreshed = await json('/junior/requests',{cookie:junior});
    assert.equal(refreshed.find(row=>row.id===high.id).status,'Open');
    await request('/junior/requests/'+high.id,{cookie:otherJunior,status:403});
    await request('/faculty/tasks',{cookie:junior,status:403});
    assert.ok((await json('/notifications',{cookie:senior})).some(item=>item.message.includes(input.topic)));
  });

  await t.test('UC-04 enforces FIFO, eligibility, task limits and atomic acceptance', async () => {
    const queue = await json('/senior/requests',{cookie:senior});
    assert.equal(queue.active,1);
    for (let i=1;i<queue.rows.length;i++) {
      const previous=queue.rows[i-1], current=queue.rows[i];
      if (previous.priority===current.priority) assert.ok(previous.submitted<=current.submitted);
      else assert.equal(previous.priority,'High');
    }
    assert.ok(queue.rows.findIndex(row=>row.id===high.id)<queue.rows.findIndex(row=>row.id===normal.id));
    const unrelated = await json('/junior/requests',{cookie:junior,body:{...input,courseId:8},status:201});
    await request('/senior/requests/'+unrelated.id+'/accept',{cookie:senior,body:schedule,status:403});
    await request('/junior/requests/'+unrelated.id+'/cancel',{cookie:junior,body:{},status:204});
    assert.equal((await json('/junior/requests/'+unrelated.id,{cookie:junior})).status,'Cancelled');
    const url = base+'/senior/requests/'+high.id+'/accept';
    const results = await Promise.all([senior,anotherSenior].map(cookie=>fetch(url,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(schedule)})));
    assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);
    const winning = results.findIndex(result=>result.status===201);
    sessionId=(await results[winning].json()).id;
    if (winning !== 0) {
      await request('/senior/sessions/'+sessionId+'/cancel',{cookie:anotherSenior,body:{},status:204});
      sessionId=(await json('/senior/requests/'+high.id+'/accept',{cookie:senior,body:schedule,status:201})).id;
    }
    await request('/senior/requests/'+normal.id+'/accept',{cookie:senior,body:{...schedule,time:'13:00'},status:409});
    await request('/junior/requests/'+high.id+'/cancel',{cookie:junior,body:{},status:409});
    const assigned=await json('/junior/requests/'+high.id,{cookie:junior});
    assert.equal(assigned.scheduled,future+'T09:00:00.000Z');
    assert.equal(assigned.room,'Library Room A102');
    assert.ok((await json('/notifications',{cookie:junior})).some(item=>item.href==='/junior/requests/'+high.id));
    assert.ok(!(await json('/senior/requests',{cookie:senior})).rows.some(row=>row.id===high.id));
  });

  await t.test('UC-06 enforces participation, attendance, eligibility and quality before approval', async () => {
    const approval={decision:'Approved',feedback:'Clear, well-supported explanations.',quality:true};
    const review='/faculty/tasks/'+high.id+'/review';
    const simulation='/faculty/sessions/'+sessionId+'/simulate';
    const participant='/sessions/'+sessionId;
    await request(review,{cookie:senior,body:approval,status:403});
    await request('/faculty/tasks/'+high.id,{cookie:otherFaculty,status:403});
    await request(review,{cookie:faculty,body:approval,status:409});
    await request(simulation,{cookie:senior,body:{scenario:'both'},status:403});
    await request(participant+'/confirm',{cookie:senior,body:{},status:409});
    const file = new FormData();
    file.append('file',new Blob(['Practice trace and test cases'],{type:'text/plain'}),'worksheet.txt');
    await request(participant+'/documents',{cookie:senior,body:file,status:204});
    const invalid = new FormData();
    invalid.append('file',new Blob(['<script></script>'],{type:'application/pdf'}),'worksheet.pdf');
    await request(participant+'/documents',{cookie:senior,body:invalid,status:400});
    await request(participant+'/notes',{cookie:senior,body:{body:'Worked through two recursion examples.'},status:204});
    const task=(await json('/faculty/tasks/'+high.id,{cookie:faculty}));
    assert.equal(task.documents[0].name,'worksheet.txt');
    assert.match(task.notes[0].body,/recursion/);
    await request('/documents/'+task.documents[0].id,{cookie:otherJunior,status:403});
    assert.equal(await (await request('/documents/'+task.documents[0].id,{cookie:faculty})).text(),'Practice trace and test cases');
    await request(simulation,{cookie:faculty,body:{scenario:'both'},status:204});
    await request(participant+'/confirm',{cookie:senior,body:{},status:204});
    await request(review,{cookie:faculty,body:approval,status:409});
    await request(participant+'/confirm',{cookie:junior,body:{},status:204});
    await request(simulation,{cookie:faculty,body:{scenario:'junior'},status:204});
    await request(review,{cookie:faculty,body:approval,status:409});
    const incomplete=await json('/faculty/tasks/'+high.id,{cookie:faculty});
    assert.equal(incomplete.evidence.seniorAttendance,null);
    assert.equal(incomplete.status,'Awaiting Review');
    await request(simulation,{cookie:faculty,body:{scenario:'both'},status:204});
    await request(review,{cookie:faculty,body:{...approval,quality:false},status:400});
    run('DELETE FROM enrollments WHERE userId=11 AND courseId=4');
    await request(review,{cookie:faculty,body:approval,status:409});
    run('INSERT INTO enrollments VALUES (11,4)');
    await request(review,{cookie:faculty,body:approval,status:204});
    await request(review,{cookie:faculty,body:approval,status:409});
    const closed=await json('/faculty/tasks/'+high.id,{cookie:faculty});
    assert.equal(closed.decision,'Approved');
    assert.equal(closed.feedback,approval.feedback);
    assert.equal(closed.status,'Completed');
    assert.equal(closed.evidence.juniorAttendance.source,'Simulated');
    const notices=await json('/notifications',{cookie:senior});
    const notice=notices.find(item=>item.message.includes('Extra credit approved'));
    assert.ok(notice);
    await request('/notifications/read',{cookie:senior,body:{id:notice.id},status:204});
    assert.equal((await json('/notifications',{cookie:senior})).find(item=>item.id===notice.id).read,1);
  });

  await t.test('Cancellation preserves history, reopens requests, and allows a new assignment', async () => {
    const accepted=await json('/senior/requests/'+normal.id+'/accept',{cookie:senior,body:{...schedule,time:'14:00'},status:201});
    await request('/senior/sessions/'+accepted.id+'/cancel',{cookie:senior,body:{},status:204});
    const open=await json('/junior/requests/'+normal.id,{cookie:junior});
    assert.equal(open.status,'Open');
    assert.equal(open.senior,null);
    assert.ok(open.history.some(item=>item.message.includes('reopened')));
    assert.equal((await json('/senior/sessions/'+accepted.id,{cookie:senior})).status,'Cancelled');
    await request('/senior/requests/'+normal.id+'/accept',{cookie:anotherSenior,body:{...schedule,time:'14:00'},status:201});
    assert.equal((await json('/senior/requests',{cookie:senior})).active,1);
  });

  await t.test('Rejection requires a reason and persists a separate credit decision', async () => {
    const accepted=await json('/senior/requests/'+rejectRequest.id+'/accept',{cookie:senior,body:{...schedule,time:'16:00'},status:201});
    await request('/faculty/sessions/'+accepted.id+'/simulate',{cookie:faculty,body:{scenario:'both'},status:204});
    for (const cookie of [senior,junior]) await request('/sessions/'+accepted.id+'/confirm',{cookie,body:{},status:204});
    const review='/faculty/tasks/'+rejectRequest.id+'/review';
    await request(review,{cookie:faculty,body:{decision:'Rejected',feedback:'   '},status:400});
    await request(review,{cookie:faculty,body:{decision:'Rejected',feedback:'The submitted work does not demonstrate the required approach.'},status:204});
    assert.equal((await json('/senior/sessions/'+accepted.id,{cookie:senior})).decision,'Rejected');
    assert.equal(one('SELECT count(*) total FROM reviews WHERE sessionId=? AND decision=?',accepted.id,'Approved').total,0);
    assert.ok((await json('/notifications',{cookie:senior})).some(item=>item.message.includes('Extra credit rejected')));
  });
});
