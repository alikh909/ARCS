import { code, dateLabel, stamp, timeLabel } from '../utils/format';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, Download, FileText, Info, Upload } from 'lucide-react';
import { useParams } from 'react-router-dom';
import {
  ActivityHistory, Badge, ConfirmModal, ErrorMessage, EvidenceChecklist, Facts, Field, Header, Loading, Panel,
  PriorityBadge, ResourceError,
} from '../components/ui';
import { useAction, useResource } from '../hooks/resources';
import { api, post } from '../services/api';
import type { Catalog, Decision, Detail, Document, Role } from '../types';

export function DetailsPage({role}:{role:Role}) {
  const {id} = useParams();
  const route = role==='junior'?'/junior/requests':role==='senior'?'/senior/sessions':'/faculty/tasks';
  const resource = useResource<Detail>(route+'/'+id);
  const back = role==='junior'?'My Requests':role==='senior'?'My Sessions':'Tasks for Review';
  if (resource.error) return <><Header title={resource.error.status===403?'403 · Access Denied':'Record unavailable'} back={{href:route,label:back}}/><ResourceError error={resource.error}/></>;
  if (!resource.data) return <Loading/>;
  const row=resource.data;
  return role==='faculty' ? <FacultyReview key={id} row={row}/> : <StudentDetails key={id} row={row} role={role} back={{href:route,label:back}}/>;
}
function TaskFacts({row,task=false}:{row:Detail;task?:boolean}) {
  return <Facts items={[
    [task?'Task ID':'Request ID',code(task?'TASK':'REQ',task?row.sessionId:row.id)],
    ['Topic',row.topic],['Course',row.course],['Junior Student',row.junior],['Senior Student',row.senior],
    ['Library Room',row.room],['Session Date',dateLabel(row.scheduled)],['Session Time',timeLabel(row.scheduled)],
    ...(!task ? [['Submitted',stamp(row.submitted)],['Exam Date',dateLabel(row.examDate)]] as [string,string][] : []),
  ]}/>;
}
function FileUpload({sessionId}:{sessionId:number}) {
  const action=useAction();
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const payload=new FormData(form);
    void action.act(()=>api('/sessions/'+sessionId+'/documents',{method:'POST',body:payload}),'Document uploaded.',()=>form.reset());
  }
  return <form className="form-stack upload-form" onSubmit={submit}>
    <Field label="Supporting document" hint="PDF, PNG, JPEG or text · Maximum 5 MB"><input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.txt" required/></Field>
    <ErrorMessage message={action.error}/>
    <button className="btn secondary" disabled={action.busy}><Upload size={16}/>{action.busy?'Uploading…':'Upload Document'}</button>
  </form>;
}
function SubmittedWork({row,editable,notes}:{row:Detail;editable?:boolean;notes?:boolean}) {
  const action=useAction();
  const [preview,setPreview]=useState<Document|null>(null);
  function saveNote(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const body=new FormData(form).get('note');
    void action.act(()=>post('/sessions/'+row.sessionId+'/notes',{body}),'Tutoring note saved.',()=>form.reset());
  }
  return <Panel title={editable?'Shared Documents and Notes':'Submitted Work'}>
    {row.documents.length ? <ul className="docs">{row.documents.map(file=><li key={file.id}><span><FileText size={17}/>{file.name}</span><div>
      <button className="btn secondary small" onClick={()=>setPreview(file)}>Preview</button>
      <a className="btn secondary icon small" aria-label={'Download '+file.name} href={'/api/documents/'+file.id+'?download=1'}><Download size={16}/></a>
    </div></li>)}</ul> : <p className="muted">No shared documents.</p>}
    {editable && row.sessionId && <FileUpload sessionId={row.sessionId}/>}
    <h3>Tutoring Notes</h3>
    {row.notes.length ? <ul className="notes">{row.notes.map((note,index)=><li key={index}><small>{note.name} · {stamp(note.created)}</small><p className="body-copy">{note.body}</p></li>)}</ul> : <p className="muted">No tutoring notes submitted.</p>}
    {notes && <form className="form-stack" onSubmit={saveNote}><Field label="Add tutoring note"><textarea rows={3} name="note" required maxLength={4000}/></Field><ErrorMessage message={action.error}/><button className="btn secondary" disabled={action.busy}>Save Note</button></form>}
    {preview && <ConfirmModal title={preview.name} onClose={()=>setPreview(null)}>
      {preview.mime.startsWith('image/') ? <img className="preview-image" alt={preview.name} src={'/api/documents/'+preview.id}/> :
        <iframe className="preview-frame" title={preview.name} src={'/api/documents/'+preview.id} sandbox={preview.mime==='application/pdf'?undefined:''}/>}
      <div className="modal-actions"><a className="btn secondary" href={'/api/documents/'+preview.id+'?download=1'}><Download size={16}/>Download</a></div>
    </ConfirmModal>}
  </Panel>;
}
function Eligibility({row}:{row:Detail}) {
  return <Panel title="Course Eligibility">
    <Facts items={[[ 'Enrolled courses',row.enrolled.map(item=>item.name).join(', ')||'None' ],['Tutoring course',row.course]]}/>
    <div className={'callout '+(row.eligible?'positive':'warning')}><Info size={16}/>{row.eligible?'Eligible through an authorized course relationship.':'No matching current enrollment for this course.'}</div>
  </Panel>;
}
function ReviewRecord({row}:{row:Detail}) {
  return <Panel title="Review Decision">
    <Facts items={[[ 'Extra credit',<Badge key="credit" value={row.decision||'Pending Review'}/> ],['Reviewing faculty',row.reviewer],['Reviewed',stamp(row.reviewed)],
      ['Quality standard confirmed',row.decision?(row.quality?'Yes':'No'):'—']]}/>
    {row.feedback && <><h3>Faculty Feedback</h3><p className="body-copy">{row.feedback}</p></>}
  </Panel>;
}
function StudentDetails({row,role,back}:{row:Detail;role:'junior'|'senior';back:{href:string;label:string}}) {
  const [cancel,setCancel]=useState(false);
  const action=useAction();
  const junior=role==='junior';
  const confirmed=junior?row.evidence.juniorConfirmed:row.evidence.seniorConfirmed;
  const mayCancel=junior?row.status==='Open':row.status==='Accepted';
  const mayConfirm=row.canConfirm&&!confirmed;
  const editable=!!row.sessionId&&['Accepted','Awaiting Review'].includes(row.status);
  const cancelPath=junior?'/junior/requests/'+row.id+'/cancel':'/senior/sessions/'+row.sessionId+'/cancel';
  return <><Header title={row.topic} description={junior?code('REQ',row.id):code('SES',row.sessionId)} back={back}
    action={<div className="inline-badges"><PriorityBadge value={row.priority}/><Badge value={row.status}/></div>}/>
    <div className="split form-layout"><div className="stack">
      <Panel title={junior?'Request Details':'Session Details'}><TaskFacts row={row}/><h3>Help Needed</h3><p className="body-copy">{row.description}</p></Panel>
      {row.sessionId && <SubmittedWork row={row} editable={editable} notes={editable&&!junior}/>}
      <ActivityHistory events={row.history}/>
    </div><div className="stack">
      <Panel title="Participation Evidence"><EvidenceChecklist evidence={row.evidence}/>
        {confirmed && <div className="callout positive"><CheckCircle2 size={16}/>You confirmed session completion.</div>}
        {mayConfirm && <button className="btn full" disabled={action.busy} onClick={()=>void action.act(()=>post('/sessions/'+row.sessionId+'/confirm'),'Session completion confirmed.')}>Confirm Completion</button>}
        {row.status==='Accepted'&&!confirmed&&!mayConfirm && <p className="muted">Completion opens at the scheduled session time.</p>}
        {!cancel && <ErrorMessage message={action.error}/>}
      </Panel>
      {!junior && <Eligibility row={row}/>}
      {row.sessionId && <ReviewRecord row={row}/>}
      {mayCancel && <Panel title={junior?'Request Actions':'Session Actions'}><button className="btn danger" onClick={()=>{action.clear();setCancel(true);}}>{junior?'Cancel Request':'Cancel Session'}</button></Panel>}
    </div></div>
    {cancel && <ConfirmModal title={junior?'Cancel Request?':'Cancel Session?'} onClose={()=>setCancel(false)} busy={action.busy}>
      <p className="body-copy">{junior?'Your open tutoring request will be withdrawn.':'The junior student will be notified and the original request will reopen.'}</p>
      <ErrorMessage message={action.error}/>
      <div className="modal-actions"><button className="btn secondary" disabled={action.busy} onClick={()=>setCancel(false)}>Keep {junior?'Request':'Session'}</button>
        <button className="btn danger" disabled={action.busy} onClick={()=>void action.act(()=>post(cancelPath),junior?'Request cancelled.':'Session cancelled and request reopened.',()=>setCancel(false))}>Confirm Cancellation</button></div>
    </ConfirmModal>}
  </>;
}
function AttendanceSimulation({sessionId}:{sessionId:number}) {
  const action=useAction();
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const scenario=new FormData(event.currentTarget).get('scenario');
    void action.act(()=>post('/faculty/sessions/'+sessionId+'/simulate',{scenario}),'Simulated attendance updated.');
  }
  return <Panel title="Development Attendance Simulator">
    <p className="muted">Generate simulated library records for this session.</p>
    <form className="form-stack" onSubmit={submit}><Field label="Attendance scenario"><select name="scenario">
      <option value="both">Record both students</option><option value="junior">Record junior only</option><option value="senior">Record senior only</option><option value="missing">Remove simulated attendance</option>
    </select></Field><ErrorMessage message={action.error}/><button className="btn secondary" disabled={action.busy}>Apply Simulated Attendance</button></form>
  </Panel>;
}
function FacultyReview({row}:{row:Detail}) {
  const catalog=useResource<Catalog>('/catalog');
  const action=useAction();
  const [quality,setQuality]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [reject,setReject]=useState(false);
  const evidenceLabels = {
    juniorConfirmed:'Junior completion confirmation',seniorConfirmed:'Senior completion confirmation',
    juniorAttendance:'Junior library attendance',seniorAttendance:'Senior library attendance',
  };
  const missing=(Object.keys(evidenceLabels) as (keyof typeof evidenceLabels)[]).filter(key=>!row.evidence[key]).map(key=>evidenceLabels[key]);
  const pending=row.status==='Awaiting Review';
  function review(decision:Decision) {
    void action.act(()=>post('/faculty/tasks/'+row.id+'/review',{decision,feedback,quality}), 'Review decision saved.',()=>setReject(false));
  }
  return <><Header title={row.decision?'Reviewed Tutoring Task':'Review Tutoring Task'} description={row.topic} back={{href:row.decision?'/faculty/reviewed':'/faculty/tasks',label:row.decision?'Reviewed Tasks':'Tasks for Review'}} action={<Badge value={row.decision||row.status}/>}/>
    <div className="split review-layout"><div className="stack">
      <Panel title="Task Details"><TaskFacts row={row} task/><h3>Help Needed</h3><p className="body-copy">{row.description}</p></Panel>
      <SubmittedWork row={row}/>
      <Panel title="Participation Evidence"><EvidenceChecklist evidence={row.evidence}/></Panel>
      <ActivityHistory events={row.history}/>
    </div><div className="stack">
      <Eligibility row={row}/>
      {row.decision ? <ReviewRecord row={row}/> : <Panel title="Review Decision">
        <div className="form-stack">
          {missing.length>0 && <div className="callout warning"><Info size={17}/><div><strong>Missing participation evidence</strong><ul>{missing.map(item=><li key={item}>{item}</li>)}</ul></div></div>}
          <Field label="Faculty Feedback" hint="A reason is required for rejection."><textarea value={feedback} onChange={event=>setFeedback(event.target.value)} maxLength={4000} rows={5}/></Field>
          <label className="checkbox"><input type="checkbox" checked={quality} onChange={event=>setQuality(event.target.checked)}/>Tutoring quality meets departmental standards.</label>
          {!pending && <p className="muted">Both students must confirm completion before a decision can be recorded.</p>}
          {!reject && <ErrorMessage message={action.error}/>}
          <div className="form-actions review-actions"><button className="btn" disabled={!pending||missing.length>0||!row.eligible||!quality||action.busy} onClick={()=>review('Approved')}>Approve Extra Credit</button>
            <button className="btn outline-gold" disabled={!pending||missing.length>0||action.busy} onClick={()=>{action.clear();setReject(true);}}>Reject Approval</button></div>
        </div>
      </Panel>}
      {catalog.data?.simulation && !row.decision && row.sessionId && <AttendanceSimulation sessionId={row.sessionId}/>}
    </div></div>
    {reject && <ConfirmModal title="Reject Extra Credit?" onClose={()=>setReject(false)} busy={action.busy}>
      <form className="form-stack" onSubmit={event=>{event.preventDefault();review('Rejected');}}><Field label="Rejection reason"><textarea value={feedback} onChange={event=>setFeedback(event.target.value)} required maxLength={4000} rows={4}/></Field>
        <ErrorMessage message={action.error}/><div className="modal-actions"><button type="button" className="btn secondary" onClick={()=>setReject(false)} disabled={action.busy}>Cancel</button><button className="btn danger" disabled={action.busy || !feedback.trim()}>Confirm Rejection</button></div>
      </form>
    </ConfirmModal>}
  </>;
}
