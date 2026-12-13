import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Notice, User } from '../types';
import { api, ApiError, errorMessage } from '../services/api';
import { Context } from './state';

export function AppProvider({children}:{children:ReactNode}) {
  const [user,setUser] = useState<User|null>(null);
  const [loading,setLoading] = useState(true);
  const [authError,setAuthError] = useState('');
  const [noticeState,setNoticeState] = useState<{userId:number;notices:Notice[];error:string}>({userId:0,notices:[],error:''});
  const [revision,setRevision] = useState(0);
  const [toast,setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const refresh = useCallback(() => setRevision(value => value + 1),[]);
  const announce = useCallback((message:string) => {
    setToast(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 4000);
  },[]);
  const checkUser = useCallback(() => {
    void api<User>('/auth/me').then(setUser).catch((error:unknown) => {
      if (!(error instanceof ApiError && error.status === 401)) setAuthError(errorMessage(error));
    }).finally(() => setLoading(false));
  },[]);
  useEffect(checkUser,[checkUser]);
  function reloadUser() {
    setLoading(true);
    setAuthError('');
    checkUser();
  }
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(refresh, 5000);
    window.addEventListener('focus',refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus',refresh); };
  },[user,refresh]);
  const userId = user?.id;
  useEffect(() => {
    let live = true;
    if (!userId) return;
    void api<Notice[]>('/notifications').then(value => {
      if (live) setNoticeState({userId,notices:value,error:''});
    }).catch((error:unknown) => {
      if (!live) return;
      setNoticeState(previous=>({userId,notices:previous.userId===userId?previous.notices:[],error:errorMessage(error)}));
      if (error instanceof ApiError && error.status === 401) setUser(null);
    });
    return () => { live = false; };
  },[userId,revision]);
  const activeNotices = noticeState.userId === userId ? noticeState : null;
  const notices = activeNotices?.notices || [];
  const noticeError = activeNotices?.error || '';
  return <Context.Provider value={{user,loading,authError,setUser,refresh,reloadUser,revision,notices,noticeError,toast,announce}}>{children}</Context.Provider>;
}
