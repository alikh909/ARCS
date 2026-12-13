import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert, Inbox, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ApiError } from '../services/api';
import { stamp } from '../utils/format';
import type { Event, Evidence } from '../types';

export function Logo() { return <span className="logo"><BookOpen size={23} strokeWidth={1.8}/><span>CS ARCS</span></span>; }
export function Header({title,description,action,back}:{title:string;description?:string;action?:ReactNode;back?:{href:string;label:string}}) {
  return <header className="page-head">{back && <Link className="back" to={back.href}><ArrowLeft size={15}/>{back.label}</Link>}<div className="head-row"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div></header>;
}
export function Panel({title,children,className=''}:{title?:string;children:ReactNode;className?:string}) {
  return <section className={'panel ' + className}>{title && <h2>{title}</h2>}{children}</section>;
}
export function Stats({items}:{items:{label:string;value:ReactNode;icon?:ReactNode}[]}) {
  return <div className="stats">{items.map(({label,value,icon}) => <section className="stat" key={label}>
    {icon && <span className="stat-icon">{icon}</span>}<div><span>{label}</span><strong>{value}</strong></div>
  </section>)}</div>;
}
const colors:Record<string,string> = {
  Open:'blue', Accepted:'green', Completed:'green', Cancelled:'gray', 'Awaiting Review':'amber',
  High:'amber', Normal:'gray', Complete:'green', 'Pending Evidence':'amber', Approved:'green', Rejected:'red', 'Ready for Review':'green',
  'Pending Review':'amber', Confirmed:'green', Recorded:'green', Missing:'amber',
};
export function Badge({value}:{value:string}) { return <span className={'badge '+ (colors[value] || 'gray')}>{value}</span>; }
export function PriorityBadge({value}:{value:'High'|'Normal'}) { return <Badge value={value}/>; }
export function Filter({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:{value:string;label:string}[]}) {
  return <label className="filter"><span>{label}</span><select value={value} onChange={event=>onChange(event.target.value)}>
    {options.map(item=><option value={item.value} key={item.value}>{item.label}</option>)}
  </select></label>;
}
export function SearchInput({value,onChange,placeholder='Search by task or student'}:{value:string;onChange:(value:string)=>void;placeholder?:string}) {
  return <label className="search"><Search size={17}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={event=>onChange(event.target.value)}/></label>;
}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Input({label,hint,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;hint?:string}) {
  return <Field label={label} hint={hint}><input {...props}/></Field>;
}
export function DatePicker(props:InputHTMLAttributes<HTMLInputElement>&{label:string;hint?:string}) {
  return <Input {...props} type="date"/>;
}
export function ErrorMessage({message}:{message?:string}) {
  return message ? <div className="error" role="alert"><CircleAlert size={17}/>{message}</div> : null;
}
export function Empty({title='No results',description='Try changing your filters.'}:{title?:string;description?:string}) {
  return <div className="empty"><Inbox size={30}/><strong>{title}</strong><p>{description}</p></div>;
}
export function Loading() { return <div className="loading" role="status">Loading…</div>; }
export function ResourceError({error}:{error:ApiError}) {
  return <div className="panel"><ErrorMessage message={error.message}/></div>;
}
export type Column<T> = { label:string; render:(row:T)=>ReactNode };
export function DataTable<T>({rows,columns,rowKey,empty,selected,onRowClick}:{rows:T[];columns:Column<T>[];rowKey:(row:T)=>number;empty?:string;selected?:number;onRowClick?:(row:T)=>void}) {
  const [page,setPage] = useState(0);
  const pageSize=8;
  const last = Math.max(0,Math.ceil(rows.length/pageSize)-1);
  const index = Math.min(page,last);
  if (!rows.length) return <div className="table-card"><Empty title={empty}/></div>;
  return <div className="table-card">
    <p className="table-scroll-hint">Swipe to see all columns</p>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Results table"><table>
      <thead><tr>{columns.map(column=><th scope="col" key={column.label}>{column.label}</th>)}</tr></thead>
      <tbody>{rows.slice(index*pageSize,index*pageSize+pageSize).map(row=><tr className={[rowKey(row)===selected?'selected':'',onRowClick?'clickable-row':''].join(' ')}
        key={rowKey(row)} onClick={onRowClick ? event=>{
          if (!(event.target instanceof Element) || event.target.closest('button,a,input,select,textarea')) return;
          onRowClick(row);
        } : undefined}>
        {columns.map(column=><td key={column.label}>{column.render(row)}</td>)}
      </tr>)}</tbody>
    </table></div>
    <Pagination page={index} last={last} size={pageSize} total={rows.length} onChange={setPage}/>
  </div>;
}
function Pagination({page,last,size,total,onChange}:{page:number;last:number;size:number;total:number;onChange:(page:number)=>void}) {
  return <div className="pagination"><span>Showing {page*size+1}–{Math.min((page+1)*size,total)} of {total}</span>{last > 0 && <div>
    <button className="btn secondary icon" aria-label="Previous page" disabled={page===0} onClick={()=>onChange(page-1)}><ChevronLeft size={16}/></button>
    <button className="btn secondary icon" aria-label="Next page" disabled={page===last} onClick={()=>onChange(page+1)}><ChevronRight size={16}/></button>
  </div>}</div>;
}
export function ConfirmModal({title,children,onClose,busy=false}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(()=>{ dialog.current?.showModal(); },[]);
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <div className="modal-head"><h2 id={titleId}>{title}</h2><button className="btn secondary icon" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={18}/></button></div>{children}
  </dialog>;
}
export function Facts({items}:{items:[string,ReactNode][]}) {
  return <dl className="facts">{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}
export function EvidenceChecklist({evidence}:{evidence:Evidence}) {
  const items = [
    ['Junior completion confirmation',evidence.juniorConfirmed,'Confirmed'],
    ['Senior completion confirmation',evidence.seniorConfirmed,'Confirmed'],
    ['Junior library attendance',evidence.juniorAttendance,'Recorded'],
    ['Senior library attendance',evidence.seniorAttendance,'Recorded'],
  ] as const;
  return <ul className="evidence">{items.map(([label,item,verified])=><li key={label}><div><strong>{label}</strong>
    {item && <small>{'confirmed' in item ? stamp(item.confirmed) : [item.source, 'In ' + stamp(item.checkIn), item.checkOut && 'Out ' + stamp(item.checkOut)].filter(Boolean).join(' · ')}</small>}</div>
    <Badge value={item ? verified : 'Missing'}/></li>)}</ul>;
}
export function ActivityHistory({events}:{events:Event[]}) {
  return <Panel title="Activity History">{events.length ? <ol className="timeline">{events.map((event,index)=><li key={index}><span>{event.message}</span><small>{stamp(event.created)}</small></li>)}</ol> : <p className="muted">No activity recorded.</p>}</Panel>;
}
export function Toast({message}:{message:string}) {
  return message ? <div className="toast" role="status"><Check size={18}/>{message}</div> : null;
}
