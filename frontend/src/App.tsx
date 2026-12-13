import { stamp } from './utils/format';
import { useState } from 'react';
import { Bell, Check, ChevronRight, LogOut, Menu, UserRound } from 'lucide-react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Empty, ErrorMessage, Facts, Header, Loading, Logo, Panel, ResourceError, Toast } from './components/ui';
import { useAction, useResource } from './hooks/resources';
import { post } from './services/api';
import { useApp } from './context/state';
import { FacultyDashboard, JuniorRequests, NewRequest, SeniorRequests, SeniorSessions } from './pages/Dashboards';
import { DetailsPage } from './pages/Details';
import { Login } from './pages/Login';
import { home, roleNames } from './types';
import type { Role, User } from './types';

const links:Record<Role,[string,string][]> = {
  junior:[['/junior/requests','My Requests'],['/junior/requests/new','New Request']],
  senior:[['/senior/requests','Available Requests'],['/senior/sessions','My Sessions']],
  faculty:[['/faculty/tasks','Tasks for Review'],['/faculty/reviewed','Reviewed Tasks']],
};
function Navbar({user}:{user:User}) {
  const { notices,setUser }=useApp();
  const { pathname } = useLocation();
  const action=useAction();
  const [expanded,setExpanded]=useState(false);
  const unread=notices.filter(notice=>!notice.read).length;
  return <header className="navbar"><div className="nav-inner">
    <Link className="nav-brand" to={home[user.role]} onClick={()=>setExpanded(false)}><Logo/></Link>
    <button type="button" className="nav-toggle" aria-label="Toggle navigation" aria-expanded={expanded} aria-controls="main-nav" onClick={()=>setExpanded(!expanded)}><Menu size={23}/></button>
    <nav id="main-nav" className={expanded?'nav-links expanded':'nav-links'} aria-label="Main navigation" onClick={()=>setExpanded(false)}>
      <div className="nav-pages">{links[user.role].map(([href,label])=><NavLink key={href} end={href.endsWith('/new') || (href==='/junior/requests' && pathname==='/junior/requests/new')} to={href}>{label}</NavLink>)}</div>
      <div className="nav-account">
        <NavLink to="/notifications"><Bell size={17}/>Notifications{unread>0&&<span className="unread-count">{unread}</span>}</NavLink>
        <NavLink to="/profile"><UserRound size={17}/>Profile</NavLink>
        <button disabled={action.busy} onClick={()=>void action.act(()=>post('/auth/logout'),'',()=>setUser(null))}><LogOut size={16}/>Log Out</button>
      </div>
    </nav>
  </div><ErrorMessage message={action.error}/></header>;
}
function ProtectedRoute({role}:{role?:Role}) {
  const {user,loading,authError,reloadUser,toast}=useApp();
  if (loading) return <Loading/>;
  if (authError) return <main className="container"><ErrorMessage message={authError}/><button className="btn" onClick={reloadUser}>Retry Connection</button></main>;
  if (!user) return <Navigate to="/login" replace/>;
  if (role && user.role!==role) return <ErrorPage denied/>;
  if (role) return <Outlet/>;
  return <><Navbar user={user}/><main className="container"><Outlet/></main><Toast message={toast}/><footer className="site-footer">Computer Science Department · Kuwait University</footer></>;
}
function ErrorPage({denied=false}:{denied?:boolean}) {
  const {user}=useApp();
  return <section className="error-page"><p className="eyebrow">{denied?'403':'404'}</p><h1>{denied?'Access Denied':'Page Not Found'}</h1>
    <p className="muted">{denied?'This page is outside your assigned role.':'The page you requested could not be found.'}</p>
    <Link className="btn" to={user?home[user.role]:'/login'}>{user?'Return to Dashboard':'Return to Log In'}</Link></section>;
}
function Profile() {
  const {data,error}=useResource<User>('/auth/me');
  return <><Header title="Profile" description="Your university account and assigned role."/>
    {error?<ResourceError error={error}/>:!data?<Loading/>:<Panel title="University Account">
      <Facts items={[[ 'Full name',data.name ],['University email',data.email],['University ID',data.universityId],['Role',roleNames[data.role]],
        ...(data.role==='senior'?[[ 'Enrolled courses',data.enrolled?.map(item=>item.name).join(', ')||'None' ]] as [string,string][]:[])]}/>
    </Panel>}
  </>;
}
function Notifications() {
  const {notices,noticeError}=useApp();
  const action=useAction();
  const unread=notices.filter(notice=>!notice.read).length;
  return <><Header title="Notifications" description={unread?unread+' unread '+(unread===1?'notification':'notifications'):'You are all caught up.'}
    action={unread>0&&<button className="btn secondary" disabled={action.busy} onClick={()=>void action.act(()=>post('/notifications/read'),'Notifications marked as read.')}><Check size={17}/>Mark All as Read</button>}/>
    <ErrorMessage message={action.error||noticeError}/>
    <Panel>{notices.length?<ul className="notices">{notices.map(notice=><li className={notice.read?'':'notice-unread'} key={notice.id}>
      <span className="notice-icon"><Bell size={17}/></span><div><Link to={notice.href}>{notice.message}<ChevronRight size={15}/></Link><small>{stamp(notice.created)}{!notice.read?' · Unread':''}</small></div>
      {!notice.read&&<button className="btn secondary small" disabled={action.busy} onClick={()=>void action.act(()=>post('/notifications/read',{id:notice.id}),'Notification marked as read.')}>Mark as Read</button>}
    </li>)}</ul>:<Empty title="No notifications yet" description="Tutoring updates and review decisions will appear here."/>}</Panel>
  </>;
}
export default function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/login" replace/>}/>
    <Route path="/login" element={<Login/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route element={<ProtectedRoute role="junior"/>}>
        <Route path="/junior/requests" element={<JuniorRequests/>}/>
        <Route path="/junior/requests/new" element={<NewRequest/>}/>
        <Route path="/junior/requests/:id" element={<DetailsPage role="junior"/>}/>
      </Route>
      <Route element={<ProtectedRoute role="senior"/>}>
        <Route path="/senior/requests" element={<SeniorRequests/>}/>
        <Route path="/senior/sessions" element={<SeniorSessions/>}/>
        <Route path="/senior/sessions/:id" element={<DetailsPage role="senior"/>}/>
      </Route>
      <Route element={<ProtectedRoute role="faculty"/>}>
        <Route path="/faculty/tasks" element={<FacultyDashboard key="pending"/>}/>
        <Route path="/faculty/tasks/:id" element={<DetailsPage role="faculty"/>}/>
        <Route path="/faculty/reviewed" element={<FacultyDashboard key="reviewed" reviewed/>}/>
      </Route>
      <Route path="/notifications" element={<Notifications/>}/>
      <Route path="/profile" element={<Profile/>}/>
      <Route path="/403" element={<ErrorPage denied/>}/>
    </Route>
    <Route path="*" element={<ErrorPage/>}/>
  </Routes>;
}
