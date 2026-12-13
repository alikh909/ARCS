export type Role = 'junior' | 'senior' | 'faculty';
export type Course = { id:number; name:string };
export type User = { id:number; role:Role; name:string; email:string; universityId:string; enrolled?:Course[] };
export type Status = 'Open' | 'Accepted' | 'Awaiting Review' | 'Completed' | 'Cancelled';
export type Decision = 'Approved' | 'Rejected';
export type Row = {
  id:number; junior:string; senior:string|null; course:string; courseId:number; topic:string;
  priority:'High'|'Normal'; status:Status; submitted:string; sessionId:number|null;
  scheduled:string|null; room:string|null; decision:Decision|null; reviewed:string|null; complete:boolean;
};
export type Event = { message:string; created:string };
export type Document = { id:number; name:string; mime:string };
export type Check = { studentId:number; confirmed:string };
export type Attendance = { studentId:number; checkIn:string; checkOut:string|null; source:string };
export type Evidence = { juniorConfirmed:Check|null; seniorConfirmed:Check|null; juniorAttendance:Attendance|null; seniorAttendance:Attendance|null };
export type Detail = Row & {
  description:string; examDate:string|null; eligible:boolean|null; enrolled:Course[];
  evidence:Evidence; documents:Document[]; notes:{ body:string; created:string; name:string }[];
  history:Event[]; canConfirm?:boolean; feedback:string|null; reviewer:string|null; quality:number|null; cancelled:string|null;
};
export type Opportunity = Pick<Detail,'id'|'topic'|'course'|'priority'|'junior'|'examDate'|'description'|'eligible'>;
export type Queue = { rows:Row[]; active:number; limit:number; enrolled:Course[] };
export type Notice = Event & { id:number; href:string; read:number };
export type Catalog = { courses:Course[]; rooms:Course[]; simulation:boolean };
export const roleNames:Record<Role,string> = { junior:'Junior Student', senior:'Senior Student', faculty:'Faculty Member' };
export const home:Record<Role,string> = { junior:'/junior/requests', senior:'/senior/requests', faculty:'/faculty/tasks' };
