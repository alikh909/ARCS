import { useEffect, useState } from 'react';
import { useApp } from '../context/state';
import { api, ApiError, errorMessage } from '../services/api';

export function useResource<T>(path:string|null): {data?:T;error?:ApiError} {
  const { revision, setUser } = useApp();
  const [snapshot,setSnapshot] = useState<{path:string;data?:T;error?:ApiError}>({path:''});
  useEffect(() => {
    if (!path) return;
    let live = true;
    void api<T>(path).then(data => { if (live) setSnapshot({ path,data }); }).catch((error:unknown) => {
      if (!live) return;
      const failure = error instanceof ApiError ? error : new ApiError(errorMessage(error),500);
      if (failure.status === 401) setUser(null);
      setSnapshot({ path,error:failure });
    });
    return () => { live = false; };
  },[path,revision,setUser]);
  return snapshot.path === path ? snapshot : {};
}
export function useAction() {
  const { refresh, announce } = useApp();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function act<T>(work:()=>Promise<T>, success:string, after?:(value:T)=>void) {
    setBusy(true);
    setError('');
    try {
      const value = await work();
      refresh();
      if (success) announce(success);
      after?.(value);
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ApiError && failure.status === 409) refresh();
    } finally {
      setBusy(false);
    }
  }
  return { busy,error,act,clear:()=>setError('') };
}
