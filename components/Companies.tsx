import React, { useState } from 'react';
import { Company } from '../types';
import { api } from '../lib/localApi';

export const companyLabel = (c: Company) => `${c.meiName} · ${c.cnpj || 'CNPJ não informado'}`;

export default function Companies({ companies, selectedId, onSelect, onCreated }: {
  companies: Company[]; selectedId: string; onSelect: (id:string)=>void;
  onCreated: (company:Company)=>void;
}) {
  const [open,setOpen] = useState(false);
  const [name,setName] = useState('');
  const [cnpj,setCnpj] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  return <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
    <h2 className="text-xl font-black">Minhas empresas</h2>
    <p className="text-slate-600">Cada empresa tem suas próprias contas, lançamentos, categorias, anotações e relatórios.</p>
    <ul className="space-y-2">{companies.map(c=><li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-xl p-3">
      <span className="min-w-0 break-words">{companyLabel(c)}</span>
      {c.id === selectedId ? <strong className="text-blue-700">Selecionada</strong> : <button className="px-4 py-3 rounded-xl bg-slate-100 font-bold" onClick={()=>onSelect(c.id)}>Selecionar</button>}
    </li>)}</ul>
    <button className="px-4 py-3 rounded-xl bg-blue-600 text-white font-bold" onClick={()=>setOpen(!open)} disabled={busy}>{open?'Cancelar':'Adicionar empresa'}</button>
    {open && <form className="space-y-3" onSubmit={async e=>{
      e.preventDefault();setBusy(true);setError('');
      try { const company = await api('/companies','POST',{meiName:name,cnpj}); onCreated(company); }
      catch(e:any){setError(e.message);} finally {setBusy(false);}
    }}>
      <label className="block font-bold">Nome da empresa<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} className="block border rounded-xl p-3 w-full mt-1" /></label>
      <label className="block font-bold">CNPJ da nova empresa<input required maxLength={18} placeholder="00.000.000/0001-00" value={cnpj} onChange={e=>setCnpj(e.target.value)} className="block border rounded-xl p-3 w-full mt-1" /></label>
      <p className="text-sm text-slate-600">A nova empresa começa sem lançamentos. Você pode completar os dados dela em Ajustes.</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="px-4 py-3 bg-blue-600 text-white font-bold rounded-xl disabled:opacity-50">{busy?'Cadastrando…':'Cadastrar empresa'}</button>
    </form>}
  </section>;
}
