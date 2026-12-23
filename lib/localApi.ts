export async function api(path: string, method = 'GET', body?: unknown, companyId?: string): Promise<any> {
  const headers: Record<string,string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (companyId) headers['X-Company-Id'] = companyId;
  const response = await fetch('/api' + path, { method, credentials: 'same-origin', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => ({ error: 'Serviço indisponível. Tente novamente em instantes.' }));
  if (!response.ok) throw new Error(data.error || 'Falha ao acessar os dados.');
  return data;
}
// Link do e-mail de nova senha: /#redefinir=<token>. Sai da barra de endereço assim que é lido.
export function takeResetToken() {
  const token = /^#redefinir=([0-9a-f]{64})$/.exec(location.hash)?.[1] || '';
  if (token) history.replaceState(null, '', location.pathname + location.search);
  return token;
}
const listeners = new Set<(event: string, session: any) => void>();
const emit = (user: any) => listeners.forEach(listener => listener(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null));
export const localAuth = { auth: {
  async getSession() { const data = await api('/auth/session'); return { data: { session: data.user ? { user: data.user } : null, signup: data.signup as 'code' | 'closed' | undefined, recovery: data.recovery === true } }; },
  async getUser() { return { data: await api('/auth/session') }; },
  onAuthStateChange(callback: (event: string, session: any) => void) { listeners.add(callback); return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }; },
  async signInWithPassword(input: {email: string; password: string}) {
    try { const data = await api('/auth/login', 'POST', input); emit(data.user); return { data: {session: data}, error: null }; }
    catch (error) { return { data: null, error }; }
  },
  async signUp(input: {email: string; password: string; code?: string; options: {data: {name: string}}}) {
    try { const data = await api('/auth/register', 'POST', {email:input.email, password:input.password, code:input.code, name:input.options.data.name}); emit(data.user); return {data: {session:data}, error:null}; }
    catch (error) { return {data:null, error}; }
  },
  async forgotPassword(email: string) { await api('/auth/forgot', 'POST', { email }); },
  async resetPassword(token: string, password: string) { await api('/auth/reset', 'POST', { token, password }); emit(null); },
  async signOut() { await api('/auth/logout','POST',{}); emit(null); }
}};
