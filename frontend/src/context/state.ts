import {createContext,useContext} from 'react';
import type {Notice,User} from '../types';

type State = {
  user:User|null; loading:boolean; authError:string; setUser:(user:User|null)=>void; refresh:()=>void; reloadUser:()=>void;
  revision:number; notices:Notice[]; noticeError:string; toast:string; announce:(message:string)=>void;
};
export const Context = createContext<State|null>(null);
export function useApp() {
  const state = useContext(Context);
  if (!state) throw new Error('Missing application provider');
  return state;
}
