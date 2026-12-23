import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Boxes, Building2, ChevronRight, FileCheck2, FlaskConical, LayoutDashboard, LogOut, Menu, Search, ShieldCheck } from 'lucide-react';
import { configured, incompleteConfig, supabase, loadWorkspace, liveRepository, demoRepository } from './api';
import { labToday, type Workspace } from './domain';
import { readDemo, saveDemo } from './demo';
import { WorkspaceContext, type ModalState } from './context';
import { Dashboard, EquipmentPage, EquipmentDetail, ClientsPage, CertificatesPage, NotFound } from './views';
import { WorkspaceModal } from './forms';

export function Brand() {
  return <div className="brand"><span className="brand-mark"><Activity size={25} strokeWidth={2.4}/></span><span>Calibra<span className="brand-accent">Flow</span></span></div>;
}
function Login() {
  const [error,setError] = useState(''); const [busy,setBusy] = useState(false);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError('');
    const f = new FormData(e.currentTarget);
    const { error } = await supabase!.auth.signInWithPassword({ email:String(f.get('email')), password:String(f.get('password')) });
    if (error) setError(error.message); setBusy(false);
  }
  return <div className="login-page"><div className="login-panel"><Brand/><div className="login-icon"><FlaskConical size={25}/></div><h1>Sign in to your workspace</h1><p>Access your laboratory’s calibration records.</p>
    <form onSubmit={submit}><label>Email address<input name="email" type="email" autoComplete="email" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
    {error && <div className="error-box" role="alert">{error}</div>}<button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17}/></button></form>
    <div className="login-note"><ShieldCheck size={16}/> Accounts are managed by your lab administrator.</div></div></div>;
}
export function App() {
  const [session,setSession] = useState<boolean | null>(configured ? null : true);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({data}) => { if (active) setSession(Boolean(data.session)); });
    const {data} = supabase.auth.onAuthStateChange((_event,s) => { if (active) setSession(Boolean(s)); });
    return () => { active = false; data.subscription.unsubscribe(); };
  },[]);
  if (incompleteConfig) return <div className="center-state"><div className="error-box">Supabase configuration is incomplete. Set both the project URL and publishable key.</div></div>;
  if (session === null) return <div className="center-state">Loading workspace…</div>;
  if (!session) return <Login/>;
  return <WorkspaceApp/>;
}
function WorkspaceApp() {
  const [data,setData] = useState<Workspace | null>(() => configured ? null : readDemo());
  const dataRef = useRef(data); dataRef.current = data;
  const [error,setError] = useState(''); const [modal,setModal] = useState<ModalState | null>(null);
  const [preview,setPreview] = useState(false); const [toast,setToast] = useState('');
  const [menu,setMenu] = useState(false);
  const location = useLocation(); const navigate = useNavigate();
  const refresh = useCallback(async () => {
    if (!configured) return;
    try { const w = await loadWorkspace(); setData(w); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load workspace.'); }
  },[]);
  useEffect(() => { void refresh(); },[refresh]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''),3500); return () => clearTimeout(timer); },[toast]);
  useEffect(() => { setMenu(false); },[location.pathname]);
  const repo = useMemo(() => configured ? liveRepository(data?.laboratory.id || '') : demoRepository(
    () => dataRef.current!, w => { dataRef.current = w; saveDemo(w); setData(w); }
  ),[data?.laboratory.id]);
  async function execute(fn:()=>Promise<void>, message:string) {
    await fn(); if (configured) await refresh(); setModal(null); setToast(message);
  }
  const view = useMemo(() => {
    if (!data || !preview || configured) return data;
    const client = data.clients[0]; if (!client) return data;
    return { ...data, membership:{ ...data.membership, role:'client' as const, client_id:client.id },
      clients:data.clients.filter(c => c.id === client.id),
      equipment:data.equipment.filter(e => e.client_id === client.id && !e.archived_at),
      calibrations:data.calibrations.filter(c => c.client_id === client.id && !c.voided_at) };
  },[data,preview]);
  if (error && !data) return <div className="center-state"><div className="error-box">{error}</div><button className="primary" onClick={() => void refresh()}>Retry</button><button onClick={() => void supabase?.auth.signOut()}>Sign out</button></div>;
  if (!view) return <div className="center-state">Loading workspace…</div>;
  const canWrite = view.membership.role !== 'client';
  const today = labToday(view.laboratory.timezone);
  const section = location.pathname.startsWith('/equipment') ? 'Equipment' : location.pathname.startsWith('/clients') ? 'Clients' : location.pathname.startsWith('/certificates') ? 'Certificates' : 'Dashboard';
  const nav = [{to:'/',label:'Dashboard',icon:LayoutDashboard},{to:'/equipment',label:'Equipment',icon:Boxes},{to:'/certificates',label:'Certificates',icon:FileCheck2}, ...(!canWrite ? [] : [{to:'/clients',label:'Clients',icon:Building2}])];
  const ctx = {data:view,repo,today,canWrite,demo:!configured,preview,setPreview:(v:boolean) => {setPreview(v); setMenu(false); navigate('/');},open:setModal,close:() => setModal(null),execute,notify:setToast};
  return <WorkspaceContext.Provider value={ctx}><div className="app-shell">
    {menu && <button className="scrim" aria-label="Close navigation" onClick={() => setMenu(false)}/>}
    <aside className={'sidebar '+(menu ? 'sidebar-open' : '')}>
      <Link className="brand-link" to="/"><Brand/></Link>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{nav.map(({to,label,icon:Icon}) => <NavLink key={to} to={to} onClick={() => setMenu(false)} end={to === '/'} className={({isActive}) => 'nav-item '+(isActive ? 'selected' : '')}><Icon size={20}/><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom">
        <div className="lab-card"><div className="lab-icon"><FlaskConical size={20}/></div><div><span className="lab-label">LABORATORY</span><strong>{view.laboratory.name}</strong></div></div>
        { !configured && <button className="sidebar-action" onClick={() => ctx.setPreview(!preview)}><ShieldCheck size={16}/>{preview ? 'Return to staff view' : 'Preview client view'}</button> }
        { configured && <button className="sidebar-action" onClick={() => void supabase!.auth.signOut()}><LogOut size={16}/> Sign out</button> }
        <div className="sidebar-foot">CalibraFlow · Workspace</div>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="breadcrumbs"><button className="menu-button" aria-label="Open navigation" onClick={() => setMenu(true)}><Menu size={22}/></button><span>Workspace</span><ChevronRight size={15}/><strong>{section}</strong></div>
      <div className="header-right"><form className="global-search" onSubmit={e => {e.preventDefault(); const q = String(new FormData(e.currentTarget).get('q') || ''); navigate('/equipment?q='+encodeURIComponent(q));}}><Search size={17}/><input name="q" aria-label="Search equipment" placeholder="Search equipment…"/></form><span className="mode-pill"><span className="online-dot"/>{configured ? 'Connected' : 'Demo mode'}</span><div className="avatar" title={view.membership.role}>{canWrite ? 'L' : 'C'}</div></div></header>
      <main className="content">
        {error && <div className="error-box" role="alert">{error}</div>}
        <Routes><Route path="/" element={<Dashboard/>}/><Route path="/equipment" element={<EquipmentPage/>}/><Route path="/equipment/:id" element={<EquipmentDetail/>}/><Route path="/certificates" element={<CertificatesPage/>}/><Route path="/clients" element={canWrite ? <ClientsPage/> : <NotFound/>}/><Route path="*" element={<NotFound/>}/></Routes>
      </main>
    </div>
    {modal && canWrite && <WorkspaceModal key={JSON.stringify(modal)} modal={modal}/>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div></WorkspaceContext.Provider>;
}
