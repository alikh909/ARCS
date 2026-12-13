export class ApiError extends Error {
  constructor(message:string, public status:number) { super(message); }
}
export async function api<T>(path:string, options?:RequestInit):Promise<T> {
  const response = await fetch('/api' + path, options);
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.message || 'Could not reach the application server.', response.status);
  return data as T;
}
export const post = <T,>(path:string, body:object = {}) => api<T>(path, {
  method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
});
export const errorMessage = (error:unknown) => error instanceof Error ? error.message : 'Something went wrong.';
