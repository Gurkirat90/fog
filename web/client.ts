import type { Card } from '../app/journey.js';

export class RequestError extends Error {
  constructor(readonly code:string,message:string) { super(message); }
}
export async function request<T>(name:string, method='GET', data?:object, signal?:AbortSignal):Promise<T> {
  const response = await fetch('./api/'+name,{method,cache:'no-store',signal,
    headers:{'X-Fog-Client':'fog-card',...(data && {'Content-Type':'application/json'})},body:JSON.stringify(data)});
  if (response.status === 401) throw new RequestError('session','Open a sample or enter your services');
  if (response.status === 403) throw new RequestError('scope','Journey access changed. Refresh this page');
  const body = await response.json();
  if (!response.ok) throw new RequestError(body.code ?? 'request',body.error ?? 'Request failed');
  return body;
}
export type Act = (name:string,body?:object) => Promise<RequestError | null>;
const key = 'fog-card:' + location.pathname;
export interface Saved {card:Card; savedAt:number}
export function forgetCard() {
  try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
}
export function savedCard():Saved | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Saved | null;
    if (saved && saved.card.expiresAt > Date.now() && document.cookie.split('; ').includes(
      'fog_view='+saved.card.id+'.'+saved.card.run)) return saved;
    forgetCard();
  } catch { forgetCard(); }
  return null;
}
export function saveCard(card:Card) {
  const saved = {card,savedAt:Date.now()};
  try { sessionStorage.setItem(key,JSON.stringify(saved)); } catch { /* Online operation remains available. */ }
  return saved;
}
export function remembered():number | null {
  try {
    const s = localStorage.getItem('fog-extra-minutes');
    const n = Number(s);
    return s !== null && Number.isSafeInteger(n) && n >= 0 ? n : null;
  } catch { return null; }
}
export function remember(n:number | null) {
  try {
    if (n === null) localStorage.removeItem('fog-extra-minutes');
    else localStorage.setItem('fog-extra-minutes',String(n));
  } catch { /* Optional device preference. */ }
}
