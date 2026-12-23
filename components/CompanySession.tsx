import React, { useEffect, useRef, useState } from 'react';
import { api, localAuth, takeResetToken } from '../lib/localApi';
import { Company } from '../types';
import Login from './Login';
import CompanyApp from '../App';

const initialResetToken = takeResetToken();

export default function CompanySession() {
  const [uid,setUid] = useState('');
  const [companies,setCompanies] = useState<Company[]>([]);
  const [selected,setSelected] = useState('');
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [view,setView] = useState<'dashboard'|'transactions'|'accounts'|'reports'|'settings'>('dashboard');
  const revision = useRef(0);
  const [loginNotice,setLoginNotice] = useState('');
  const [resetToken,setResetToken] = useState(initialResetToken);
  useEffect(()=>{
    const read=()=>{const token=takeResetToken();if(token)setResetToken(token);};
    addEventListener('hashchange',read);
    return ()=>removeEventListener('hashchange',read);
  },[]);
  useEffect(()=>{
    const load = async (user:any) => {
      const current=++revision.current;setError('');setLoading(true);setCompanies([]);setSelected('');setUid(user?.id || '');
      if (!user) {setLoading(false);return;}
      try {
        const list:Company[]=await api('/companies');
        if(current!==revision.current)return;
        let stored='';try {stored=sessionStorage.getItem('mei-company-'+user.id)||'';}catch{}
        setCompanies(list);setSelected(list.find(c=>c.id===stored)?.id || list[0]?.id || '');
        if(!list.length)throw new Error('Nenhuma empresa encontrada.');
      }catch(e:any){if(current===revision.current)setError(e.message);}
      finally{if(current===revision.current)setLoading(false);}
    };
    const initial=revision.current;
    localAuth.auth.getSession().then(({data})=>{if(revision.current===initial)void load(data.session?.user);}).catch(e=>{setError(e.message);setLoading(false);});
    const {data}=localAuth.auth.onAuthStateChange((_event,session)=>{setView('dashboard');void load(session?.user);});
    return ()=>{revision.current++;data.subscription.unsubscribe();};
  },[]);
  const select=(id:string)=>{
    if(!companies.some(c=>c.id===id))return;
    setSelected(id);try{sessionStorage.setItem('mei-company-'+uid,id);}catch{}
  };
  if(resetToken)return <Login key={resetToken} resetToken={resetToken} onResetEnd={notice=>{setLoginNotice(notice);setResetToken('');}} onLogin={()=>{}}/>;
  if(error)return <div className="p-8"><p role="alert">{error}</p><button onClick={()=>location.reload()} className="p-3 bg-blue-600 text-white rounded-xl">Tentar novamente</button></div>;
  if(loading)return <p className="p-8" role="status">Carregando suas empresas…</p>;
  if(!uid)return <Login initialNotice={loginNotice} onLogin={()=>{}}/>;
  return <CompanyApp key={uid+':'+selected} userId={uid} companyId={selected} companies={companies}
    view={view} setView={setView} onSelectCompany={select}
    onCompanySaved={profile=>setCompanies(list=>list.map(c=>c.id===profile.companyId?{...c,meiName:profile.meiName,cnpj:profile.cnpj,razaoSocial:profile.razaoSocial}:c))}
    onCompanyCreated={company=>{setCompanies(list=>[...list,company]);setSelected(company.id);try{sessionStorage.setItem('mei-company-'+uid,company.id);}catch{}}}/>;
}
