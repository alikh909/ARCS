import { code, dateLabel, options, stamp, kuwaitToday } from '../utils/format';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarCheck, CheckCircle2, ClipboardList, Clock3, FileCheck2, Info, Plus, TriangleAlert } from 'lucide-react';
import {
  Badge, ConfirmModal, DataTable, DatePicker, Empty, ErrorMessage, Facts, Field, Filter, Header, Input, Loading,
  Panel, PriorityBadge, ResourceError, SearchInput, Stats,
} from '../components/ui';
import type { Column } from '../components/ui';
import { useAction, useResource } from '../hooks/resources';
import { post } from '../services/api';
import type { Catalog, Opportunity, Queue, Row } from '../types';

const statuses=['Open','Accepted','Awaiting Review','Completed','Cancelled'];
const key = (row:Row) => row.id;
const topic:Column<Row> = {label:'Topic',render:row=><strong>{row.topic}</strong>};
const course:Column<Row> = {label:'Course',render:row=>row.course};
const priority:Column<Row> = {label:'Priority',render:row=><PriorityBadge value={row.priority}/>};
const status:Column<Row> = {label:'Status',render:row=><Badge value={row.status}/>};
const match = (row:Row,q:string) => [row.topic,row.senior,row.junior,code('TASK',row.sessionId)].some(value=>value?.toLowerCase().includes(q.trim().toLowerCase()));
const courseOptions = (rows:Row[]) => options('All courses',[...new Set(rows.map(row=>row.course))].sort());

export function JuniorRequests() {
  const {data,error} = useResource<Row[]>('/junior/requests');
  const [filter,setFilter] = useState('');
  const rows = data?.filter(row=>!filter||row.status===filter) ?? [];
  const columns:Column<Row>[] = [
    {...topic,label:'Request'},course,priority,status,{label:'Submitted',render:row=>dateLabel(row.submitted)},
    {label:'Actions',render:row=><Link className="btn secondary small" to={'/junior/requests/'+row.id}>View Details</Link>},
  ];
  return <><Header title="My Requests" description="Track your tutoring requests and upcoming support." action={<Link className="btn" to="/junior/requests/new"><Plus size={17}/>New Request</Link>}/>
    {error ? <ResourceError error={error}/> : !data ? <Loading/> : <>
      <Stats items={['Open','Accepted','Completed'].map(label=>({label,value:data.filter(row=>row.status===label).length}))}/>
      <div className="toolbar"><Filter label="Status" value={filter} onChange={setFilter} options={options('All statuses',statuses)}/></div>
      <DataTable key={filter} rows={rows} columns={columns} rowKey={key} empty="No tutoring requests to show"/>
    </>}
  </>;
}
const advice = [
  ['Choose the relevant course','Select the course where you need help so the request reaches eligible tutors.'],
  ['Describe what you have tried','Share the exercise, where you got stuck, and the approaches you already attempted.'],
  ['Include your exam date','Requests for exams within seven days receive High priority.'],
];
export function NewRequest() {
  const catalog = useResource<Catalog>('/catalog');
  const action = useAction();
  const navigate = useNavigate();
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void action.act(()=>post('/junior/requests',{courseId:Number(form.get('course')),topic:form.get('topic'),description:form.get('description'),examDate:form.get('exam')}),'Tutoring request submitted.',()=>navigate('/junior/requests'));
  }
  return <><Header title="New Tutoring Request" description="Tell us what you need help with." back={{href:'/junior/requests',label:'My Requests'}}/>
    <div className="split form-layout"><Panel>
      {catalog.error ? <ResourceError error={catalog.error}/> : !catalog.data ? <Loading/> : <form className="form-stack" onSubmit={submit}>
        <Field label="Course *"><select name="course" defaultValue="" required><option value="" disabled>Select a course</option>{catalog.data.courses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Input name="topic" label="Topic *" placeholder="e.g. Recursion fundamentals" required maxLength={120}/>
        <Field label="Help Needed *"><textarea name="description" rows={6} maxLength={4000} placeholder="Describe the problem and what you have already tried." required/></Field>
        <DatePicker name="exam" label="Exam Date (optional)" hint="Used to calculate request priority."/>
        <ErrorMessage message={action.error}/>
        <div className="form-actions"><Link className="btn secondary" to="/junior/requests">Cancel</Link><button className="btn" disabled={action.busy}>{action.busy?'Submitting…':'Submit Request'}</button></div>
      </form>}
    </Panel><Panel title="Before you submit"><ol className="advice">{advice.map(([heading,body],index)=><li key={heading}><span>{index+1}</span><div><strong>{heading}</strong><p>{body}</p></div></li>)}</ol></Panel></div>
  </>;
}
export function SeniorRequests() {
  const queue = useResource<Queue>('/senior/requests');
  const catalog = useResource<Catalog>('/catalog');
  const [selected,setSelected] = useState<number|null>(null);
  const [accept,setAccept] = useState<Opportunity|null>(null);
  const [minimumDate,setMinimumDate] = useState(kuwaitToday);
  const id = queue.data?.rows.find(row=>row.id===selected)?.id ?? queue.data?.rows[0]?.id;
  const detail = useResource<Opportunity>(id ? '/senior/requests/'+id : null);
  const navigate = useNavigate();
  const action = useAction();
  const columns:Column<Row>[] = [
    {...topic,label:'Request Title'},course,priority,{label:'Posted',render:row=>dateLabel(row.submitted)},
    {label:'Action',render:row=><button className="btn outline-gold small" aria-pressed={row.id===id} onClick={()=>setSelected(row.id)}>View Details</button>},
  ];
  const active = queue.data ? queue.data.active>=queue.data.limit : false;
  const blocked = accept && (!accept.eligible
    ? 'Your current enrollment does not match an authorized course relationship.'
    : active ? 'You have reached your active-task limit.' : '');
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accept) return;
    const form = new FormData(event.currentTarget);
    void action.act(()=>post<{id:number}>('/senior/requests/'+accept.id+'/accept',{date:form.get('date'),time:form.get('time'),roomId:Number(form.get('room'))}),
      'Request accepted and session scheduled.',value=>navigate('/senior/sessions/'+value.id));
  }
  return <><Header title="Find a request. Make a difference." description="Explore tutoring opportunities related to your enrolled courses."/>
    {queue.error ? <ResourceError error={queue.error}/> : !queue.data ? <Loading/> : <>
      <Stats items={[
        {label:'Active Tasks',value:queue.data.active+' / '+queue.data.limit,icon:<Clock3 size={18}/>},
        {label:'Enrolled Courses',value:<span className="course-stat">{queue.data.enrolled.map(item=>item.name).join(', ') || 'None'}</span>,icon:<BookOpen size={18}/>},
      ]}/>
      <div className="split requests-layout"><DataTable rows={queue.data.rows} columns={columns} rowKey={key} selected={id} onRowClick={row=>setSelected(row.id)} empty="No open tutoring requests"/>
        <Panel title={detail.data?.topic || 'Request Details'}>
          {!id ? <Empty title="No request selected" description="New open requests will appear in the table."/> : detail.error ? <ResourceError error={detail.error}/> : !detail.data ? <Loading/> : <>
            <div className="inline-badges"><Badge value={detail.data.course}/><PriorityBadge value={detail.data.priority}/></div>
            <Facts items={[[ 'Request ID',code('REQ',detail.data.id) ],['Requested by',detail.data.junior],['Exam date',dateLabel(detail.data.examDate)]]}/>
            <h3>Help Needed</h3><p className="body-copy">{detail.data.description}</p>
            <div className={detail.data.eligible?'callout positive':'callout warning'}><Info size={16}/>{detail.data.eligible?'Your enrollment qualifies for this course.':'Your current enrollment does not match an authorized course relationship.'}</div>
            {active && <p className="muted">You have reached your active-task limit.</p>}
            <button className="btn full" onClick={()=>{action.clear();setMinimumDate(kuwaitToday());setAccept(detail.data ?? null);}}>Accept Request</button>
            <ErrorMessage message={catalog.error?.message}/>
          </>}
        </Panel>
      </div>
    </>}
    {accept && <ConfirmModal title="Accept Tutoring Request" busy={action.busy} onClose={()=>setAccept(null)}>
      <p className="muted">{accept.topic} · {accept.course}</p>
      {blocked ? <>
        <div className="callout warning" role="status"><Info size={16}/>{blocked}</div>
        <div className="modal-actions"><button className="btn secondary" onClick={()=>setAccept(null)}>Close</button></div>
      </> : <form className="form-stack" onSubmit={submit}>
        {catalog.error ? <ResourceError error={catalog.error}/> : !catalog.data && <Loading/>}
        <DatePicker label="Session date" name="date" min={minimumDate} required/>
        <Input label="Session time (Kuwait)" name="time" type="time" required/>
        <Field label="Designated library room"><select name="room" defaultValue="" required><option value="" disabled>Select a room</option>{catalog.data?.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></Field>
        <ErrorMessage message={action.error}/>
        <div className="modal-actions"><button type="button" className="btn secondary" disabled={action.busy} onClick={()=>setAccept(null)}>Cancel</button><button className="btn" disabled={action.busy || !catalog.data}>Confirm Acceptance</button></div>
      </form>}
    </ConfirmModal>}
  </>;
}
export function SeniorSessions() {
  const {data,error} = useResource<Row[]>('/senior/sessions');
  const [filter,setFilter] = useState('');
  const [courseFilter,setCourse] = useState('');
  const columns:Column<Row>[] = [
    {label:'Session ID',render:row=>code('SES',row.sessionId)},topic,{label:'Junior Student',render:row=>row.junior},course,
    {label:'Scheduled Date',render:row=>stamp(row.scheduled)},{label:'Library Room',render:row=>row.room},status,
    {label:'Action',render:row=><Link className="btn secondary small" to={'/senior/sessions/'+row.sessionId}>View Session</Link>},
  ];
  return <><Header title="My Sessions" description="Manage your scheduled sessions, evidence, and extra-credit decisions."/>
    {error ? <ResourceError error={error}/> : !data ? <Loading/> : <>
      <Stats items={[
        {label:'Active Sessions',value:data.filter(row=>row.status==='Accepted').length,icon:<CalendarCheck size={18}/>},
        {label:'Awaiting Review',value:data.filter(row=>row.status==='Awaiting Review').length,icon:<Clock3 size={18}/>},
        {label:'Completed Sessions',value:data.filter(row=>row.status==='Completed').length,icon:<CheckCircle2 size={18}/>},
        {label:'Approved Extra Credit',value:data.filter(row=>row.decision==='Approved').length,icon:<FileCheck2 size={18}/>},
      ]}/>
      <div className="toolbar"><Filter label="Course" value={courseFilter} onChange={setCourse} options={courseOptions(data)}/><Filter label="Status" value={filter} onChange={setFilter} options={options('All statuses',statuses.slice(1))}/></div>
      <DataTable key={filter+courseFilter} rows={data.filter(row=>(!filter||row.status===filter)&&(!courseFilter||row.course===courseFilter))} columns={columns} rowKey={row=>row.sessionId!} empty="No sessions to show"/>
    </>}
  </>;
}
export function FacultyDashboard({reviewed=false}:{reviewed?:boolean}) {
  const {data,error} = useResource<Row[]>('/faculty/tasks');
  const [search,setSearch] = useState('');
  const [courseFilter,setCourse] = useState('');
  const [filter,setFilter] = useState('');
  const pending = data?.filter(row=>!row.decision) || [];
  const finished = data?.filter(row=>row.decision) || [];
  const rows = reviewed ? finished : pending;
  const evidenceLabel = (row:Row) => row.complete ? 'Complete' : 'Pending Evidence';
  const actionColumn:Column<Row> = {label:'Action',render:row=><Link className={'btn small '+(!reviewed&&row.complete?'gold':'secondary')} to={'/faculty/tasks/'+row.id}>{reviewed||!row.complete?'View':'Review'}</Link>};
  const columns:Column<Row>[] = reviewed ? [
    {label:'Task ID',render:row=>code('TASK',row.sessionId)},topic,{label:'Junior Student',render:row=>row.junior},
    {label:'Senior Student',render:row=>row.senior},course,{label:'Review Decision',render:row=><Badge value={row.decision!}/>},
    {label:'Reviewed Date',render:row=>dateLabel(row.reviewed)},actionColumn,
  ] : [
    {...topic,label:'Task'},{label:'Senior Student',render:row=>row.senior},course,{label:'Evidence',render:row=><Badge value={evidenceLabel(row)}/>},
    {label:'Status',render:row=><Badge value={row.complete?'Ready for Review':row.status==='Accepted'?'Accepted':'Pending Evidence'}/>},actionColumn,
  ];
  return <><Header title={reviewed?'Reviewed Tasks':'Tasks Awaiting Review'} description={reviewed?'Browse recorded decisions and supporting evidence.':'Review tutoring evidence and recognize student contributions.'}/>
    {error ? <ResourceError error={error}/> : !data ? <Loading/> : <>
      <Stats items={reviewed?[
        {label:'Total Reviewed',value:finished.length,icon:<ClipboardList size={18}/>},
        {label:'Approved',value:finished.filter(row=>row.decision==='Approved').length,icon:<CheckCircle2 size={18}/>},
        {label:'Rejected',value:finished.filter(row=>row.decision==='Rejected').length,icon:<TriangleAlert size={18}/>},
      ]:[
        {label:'Awaiting Review',value:pending.filter(row=>row.status==='Awaiting Review').length,icon:<ClipboardList size={18}/>},
        {label:'Missing Evidence',value:pending.filter(row=>!row.complete).length,icon:<TriangleAlert size={18}/>},
        {label:'Reviewed',value:finished.length,icon:<FileCheck2 size={18}/>},
      ]}/>
      <div className="toolbar"><SearchInput value={search} onChange={setSearch}/><Filter label="Course" value={courseFilter} onChange={setCourse} options={courseOptions(rows)}/>
        <Filter label={reviewed?'Decision':'Evidence'} value={filter} onChange={setFilter} options={options(reviewed?'All decisions':'All evidence',reviewed?['Approved','Rejected']:['Complete','Pending Evidence'])}/>
      </div>
      <DataTable key={search+courseFilter+filter} rows={rows.filter(row=>match(row,search)&&(!courseFilter||row.course===courseFilter)&&(!filter||(reviewed?row.decision:evidenceLabel(row))===filter))} columns={columns} rowKey={key} empty={reviewed?'No reviewed tasks to show':'No assigned tasks to show'}/>
    </>}
  </>;
}
