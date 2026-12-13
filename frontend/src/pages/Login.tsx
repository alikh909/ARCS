import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, BookOpen, Eye, EyeOff, GraduationCap, Landmark, LockKeyhole, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmModal, ErrorMessage, Field, Loading, Logo } from '../components/ui';
import { useAction } from '../hooks/resources';
import { post } from '../services/api';
import { useApp } from '../context/state';
import { home, roleNames } from '../types';
import type { Role, User } from '../types';

const roleIcons = { junior:BookOpen, senior:GraduationCap, faculty:Landmark };
function RoleSelection({role,onChange}:{role:Role;onChange:(value:Role)=>void}) {
  return <fieldset className="role-field"><legend>Select your role</legend><div className="roles">
    {(Object.keys(roleNames) as Role[]).map(value=>{
      const Icon=roleIcons[value];
      return <label className="role-card" key={value}><input type="radio" name="role" value={value} checked={role===value} onChange={()=>onChange(value)}/><Icon size={20}/><span>{roleNames[value]}</span></label>;
    })}
  </div></fieldset>;
}
export function Login() {
  const { loading,authError,reloadUser,setUser } = useApp();
  const navigate = useNavigate();
  const [role,setRole] = useState<Role>('junior');
  const [visible,setVisible] = useState(false);
  const [forgot,setForgot] = useState(false);
  const action = useAction();
  if (loading) return <Loading/>;
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void action.act(()=>post<User>('/auth/login',{ email:data.get('email'), password:data.get('password'), role, remember:data.has('remember') }),'',user=>{
      setUser(user);
      navigate(home[user.role],{replace:true});
    });
  }
  return <main className="login">
    <section className="login-brand"><Logo/>
      <div className="brand-copy"><h1>Learn together.<br/> Achieve more.</h1><p>Connect with peers. Build understanding. Earn recognition.</p></div>
      <div className="brand-footer"><span>Kuwait University · Computer Science Department</span><small>Computer Science Assistance Request and Credit System</small></div>
    </section>
    <section className="login-main"><div className="login-content">
      <p className="eyebrow">Welcome Back</p><h2>Your next breakthrough<br className="desktop-break"/> starts here.</h2>
      <p className="muted login-intro">Sign in with your university account.</p>
      {authError && <div><ErrorMessage message={authError}/><button className="text-button" onClick={reloadUser}>Retry connection</button></div>}
      <form onSubmit={submit} className="form-stack">
        <RoleSelection role={role} onChange={setRole}/>
        <Field label="University Email"><span className="input-icon"><Mail size={17}/><input name="email" type="email" autoComplete="username" placeholder="name@ku.example" required/></span></Field>
        <Field label="Password"><span className="input-icon"><LockKeyhole size={17}/><input name="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Enter your password" required/><button className="reveal" type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></Field>
        <div className="login-options"><label className="checkbox"><input name="remember" type="checkbox"/>Remember Me</label><button type="button" className="text-button" onClick={()=>setForgot(true)}>Forgot Password?</button></div>
        <ErrorMessage message={action.error}/>
        <button className="btn login-button" disabled={action.busy}>{action.busy?'Signing in…':'Log In'}<ArrowRight size={16}/></button>
      </form>
      <footer>CS ARCS · Kuwait University</footer>
    </div></section>
    {forgot && <ConfirmModal title="Forgot Password" onClose={()=>setForgot(false)}><p className="muted">For a university account, contact your department administrator to recover access. For the local demonstration, use the credentials in the project README.</p><div className="modal-actions"><button className="btn" onClick={()=>setForgot(false)}>Return to Log In</button></div></ConfirmModal>}
  </main>;
}
