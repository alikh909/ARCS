export const dateLabel = (value?:string|null) => value ? new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kuwait'}).format(new Date(value)) : '—';
export const timeLabel = (value?:string|null) => value ? new Intl.DateTimeFormat('en-GB',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kuwait'}).format(new Date(value)) : '—';
export const stamp = (value?:string|null) => value ? dateLabel(value) + ' · ' + timeLabel(value) : '—';
export const code = (prefix:string,id:number|null) => id == null ? '—' : prefix + '-' + String(id).padStart(4,'0');
export const options = (all:string, values:string[]) => [{ value:'',label:all },...values.map(value=>({value,label:value}))];
export const kuwaitToday = () => new Date(Date.now()+10800000).toISOString().slice(0,10);
