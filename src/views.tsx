import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Activity, AlertCircle, Archive, ArrowDownRight, ArrowRight, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, CircleDashed, ClipboardCheck, FileText, Gauge, Plus, QrCode, Search, SlidersHorizontal, Thermometer, Wrench, Zap, Boxes, Building2, Pencil, RotateCcw, ExternalLink } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useWorkspace } from './context';
import { displayDate, dueStatus, latestFor, type Equipment, type Status } from './domain';

export function StatusBadge({status}:{status:Status}) {
  return <span className={'status status-'+status.toLowerCase().replace(' ','-')}><span/>{status}</span>;
}
function EquipmentIcon({item}:{item:Equipment}) {
  const name = item.name.toLowerCase();
  const Icon = name.includes('temp') || name.includes('thermo') ? Thermometer : name.includes('pressure') || name.includes('gauge') || name.includes('manometer') ? Gauge : name.includes('torque') || name.includes('wrench') ? Wrench : name.includes('multi') ? Zap : Boxes;
  const tone = Icon === Thermometer ? 'purple' : Icon === Wrench ? 'orange' : Icon === Zap ? 'blue' : 'teal';
  return <span className={'equipment-icon '+tone}><Icon size={20} strokeWidth={1.8}/></span>;
}
function getStatus(item:Equipment, records:ReturnType<typeof useWorkspace>['data']['calibrations'], today:string):Status {
  return dueStatus(latestFor(records,item.id)?.next_due_on,today);
}
function EquipmentTable({items}:{items:Equipment[]}) {
  const {data,today} = useWorkspace();
  return <div className="table-scroll"><table className="equipment-table asset-table"><thead><tr><th>Equipment</th><th>Client</th><th>Next due</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
    <tbody>{items.map(item => {
      const record = latestFor(data.calibrations,item.id); const client = data.clients.find(c => c.id === item.client_id);
      return <tr key={item.id}><td><Link className="equipment-link" to={'/equipment/'+item.id}><EquipmentIcon item={item}/><span><strong>{item.name}</strong><small>{item.serial_number}</small></span></Link></td>
      <td className="muted-cell">{client?.name || '—'}</td><td className="date-cell">{displayDate(record?.next_due_on)}</td>
      <td>{item.archived_at ? <span className="status status-archived"><span/>Archived</span> : <StatusBadge status={getStatus(item,data.calibrations,today)}/>}</td>
      <td><Link className="row-arrow" aria-label={'Open '+item.name} to={'/equipment/'+item.id}><ChevronRight size={18}/></Link></td></tr>;
    })}</tbody></table></div>;
}
function Empty({title,description,action}:{title:string;description:string;action?:React.ReactNode}) {
  return <div className="empty"><div className="empty-icon"><CircleDashed size={24}/></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}
export function Dashboard() {
  const {data,today,canWrite,open} = useWorkspace();
  const active = data.equipment.filter(e => !e.archived_at);
  const counts = { total:active.length, overdue:0, soon:0, active:0 };
  for (const e of active) { const status = getStatus(e,data.calibrations,today); if (status === 'Overdue') counts.overdue++; else if (status === 'Due soon') counts.soon++; else if (status === 'Active') counts.active++; }
  const attention = active.filter(e => ['Overdue','Due soon'].includes(getStatus(e,data.calibrations,today))).sort((a,b) => (latestFor(data.calibrations,a.id)?.next_due_on || '').localeCompare(latestFor(data.calibrations,b.id)?.next_due_on || ''));
  const cards = [
    {label:'Total equipment',value:counts.total,sub:'In your workspace',icon:Boxes,tone:'teal'},
    {label:'Overdue',value:counts.overdue,sub:'Past due date',icon:AlertCircle,tone:'red'},
    {label:'Due soon',value:counts.soon,sub:'Within 30 days',icon:CalendarClock,tone:'orange'},
    {label:'Active',value:counts.active,sub:'Up to date',icon:CheckCircle2,tone:'green'}
  ];
  return <>
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>WORKSPACE OVERVIEW</div><h1>Dashboard</h1><p>Monitor equipment and upcoming calibration deadlines.</p></div>
      {canWrite && <button className="primary" onClick={() => open({kind:'equipment'})}><Plus size={18}/> Add equipment</button>}</div>
    <div className="stat-grid">{cards.map(({label,value,sub,icon:Icon,tone}) => <div className="stat-card" key={label}><div className="stat-top"><span className={'stat-icon '+tone}><Icon size={21}/></span><span className="stat-label">{label}</span></div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div></div>)}</div>
    <div className="dashboard-grid"><section className="panel recent-panel"><div className="panel-heading"><div><h2>Equipment overview</h2><p>Your latest equipment records</p></div><Link className="text-link" to="/equipment">View all <ArrowRight size={16}/></Link></div>
      {active.length ? <EquipmentTable items={active.slice(0,6)}/> : <Empty title="No equipment yet" description="Add your first item to start tracking calibrations." action={canWrite && <button className="primary" onClick={() => open({kind:'equipment'})}><Plus size={16}/> Add equipment</button>}/>}
      {active.length > 0 && <div className="panel-footer"><span>Showing {Math.min(6,active.length)} of {active.length} equipment</span><Link to="/equipment">Browse equipment <ArrowRight size={14}/></Link></div>}
    </section>
    <section className="panel attention-panel"><div className="panel-heading"><div><div className="section-icon"><CalendarClock size={18}/></div><h2>Attention needed</h2><p>Upcoming and overdue items</p></div></div>
      {attention.length ? <div className="attention-list">{attention.slice(0,5).map(e => {
        const due = latestFor(data.calibrations,e.id)?.next_due_on; const status = getStatus(e,data.calibrations,today);
        return <Link className="attention-item" to={'/equipment/'+e.id} key={e.id}><span className={'attention-dot '+(status === 'Overdue' ? 'red-dot' : 'orange-dot')}/><span className="attention-copy"><strong>{e.name}</strong><small>{displayDate(due)}</small></span><ChevronRight size={16}/></Link>;
      })}</div> : <Empty title="All clear" description="No equipment is due in the next 30 days."/>}
      <div className="attention-note"><Activity size={15}/> Based on laboratory time</div>
    </section></div>
  </>;
}
export function EquipmentPage() {
  const {data,today,canWrite,open} = useWorkspace(); const [params,setParams] = useSearchParams();
  const query = params.get('q') || ''; const [client,setClient] = useState(''); const [status,setStatus] = useState(''); const [archived,setArchived] = useState(false);
  const items = useMemo(() => data.equipment.filter(e => Boolean(e.archived_at) === archived &&
    (!client || e.client_id === client) && (!status || getStatus(e,data.calibrations,today) === status) &&
    (!query || [e.name,e.serial_number,e.manufacturer,e.model].some(v => v?.toLowerCase().includes(query.toLowerCase())))),
    [data,archived,client,status,query,today]);
  return <><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>ASSET REGISTER</div><h1>Equipment</h1><p>Manage equipment and calibration schedules.</p></div>{canWrite && <button className="primary" onClick={() => open({kind:'equipment'})}><Plus size={18}/> Add equipment</button>}</div>
    <section className="panel"><div className="filter-bar"><div className="filter-search"><Search size={18}/><input aria-label="Search equipment" placeholder="Search name or serial number" value={query} onChange={e => setParams(e.target.value ? {q:e.target.value} : {},{replace:true})}/></div>
      <select aria-label="Filter by client" value={client} onChange={e => setClient(e.target.value)}><option value="">All clients</option>{data.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{['Active','Due soon','Overdue','No date'].map(s => <option key={s}>{s}</option>)}</select>
      {canWrite && <button className={'secondary '+(archived ? 'toggle-active' : '')} onClick={() => setArchived(!archived)}><Archive size={16}/> {archived ? 'Show active' : 'Archived'}</button>}
    </div>{items.length ? <EquipmentTable items={items}/> : <Empty title="No matching equipment" description="Try another filter or add a new equipment record." action={canWrite && !archived && <button className="primary" onClick={() => open({kind:'equipment'})}><Plus size={16}/> Add equipment</button>}/>}
    <div className="panel-footer">{items.length} records</div></section></>;
}
export function ClientsPage() {
  const {data,open} = useWorkspace();
  return <><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>ORGANIZATIONS</div><h1>Clients</h1><p>Manage the organizations served by your laboratory.</p></div><button className="primary" onClick={() => open({kind:'client'})}><Plus size={18}/> Add client</button></div>
    <section className="panel"><div className="panel-heading"><div><h2>Client directory</h2><p>{data.clients.length} organizations</p></div></div>
    {data.clients.length ? <div className="table-scroll"><table className="equipment-table"><thead><tr><th>Organization</th><th>Contact email</th><th>Equipment</th><th/></tr></thead><tbody>{data.clients.map(c => <tr key={c.id}><td><div className="equipment-link"><span className="equipment-icon teal"><Building2 size={20}/></span><strong>{c.name}</strong></div></td><td>{c.contact_email || '—'}</td><td>{data.equipment.filter(e => e.client_id === c.id && !e.archived_at).length}</td><td><button className="secondary" onClick={() => open({kind:'client',id:c.id})}><Pencil size={15}/> Edit</button></td></tr>)}</tbody></table></div> : <Empty title="No clients yet" description="Add an organization to register its equipment."/>}</section></>;
}
export function CertificatesPage() {
  const {data,repo,notify} = useWorkspace();
  const [query,setQuery] = useState('');
  const records = data.calibrations.filter(c => !c.voided_at &&
    (!query || [c.certificate_number,data.equipment.find(e => e.id === c.equipment_id)?.name].some(v => v?.toLowerCase().includes(query.toLowerCase()))))
    .sort((a,b) => b.calibrated_on.localeCompare(a.calibrated_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  async function openPdf(id:string) {
    const tab = window.open('about:blank','_blank'); if (tab) tab.opener = null;
    try { const url = await repo.certificate(id); if (tab) tab.location.href = url; else notify('Allow pop-ups to open the certificate.'); }
    catch (e) { tab?.close(); notify(e instanceof Error ? e.message : 'Unable to open certificate.'); }
  }
  return <><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>CERTIFICATE REGISTER</div><h1>Certificates</h1><p>Browse valid calibration records and their attached PDFs.</p></div></div>
    <section className="panel"><div className="filter-bar"><div className="filter-search"><Search size={18}/><input aria-label="Search certificates" placeholder="Search certificate or equipment" value={query} onChange={e => setQuery(e.target.value)}/></div></div>
    {records.length ? <div className="table-scroll"><table className="equipment-table"><thead><tr><th>Certificate</th><th>Equipment</th><th>Calibrated</th><th>Next due</th><th/></tr></thead><tbody>
      {records.map(c => {
        const item = data.equipment.find(e => e.id === c.equipment_id);
        return <tr key={c.id}><td><div className="equipment-link"><span className="equipment-icon teal"><FileText size={19}/></span><strong>{c.certificate_number || 'Calibration record'}</strong></div></td>
          <td>{item ? <Link className="text-link" to={'/equipment/'+item.id}>{item.name}</Link> : 'Previous equipment assignment'}</td>
          <td>{displayDate(c.calibrated_on)}</td><td>{displayDate(c.next_due_on)}</td>
          <td>{c.file_path ? <button className="secondary" onClick={() => void openPdf(c.id)}><FileText size={15}/> Open PDF</button> : '—'}</td></tr>;
      })}</tbody></table></div> : <Empty title="No certificates found" description="Valid calibration records will appear here."/>}
    <div className="panel-footer">{records.length} records</div></section></>;
}
export function EquipmentDetail() {
  const {id} = useParams(); const {data,today,canWrite,open,repo,notify} = useWorkspace();
  const item = data.equipment.find(e => e.id === id); const [qr,setQr] = useState(false);
  if (!item) return <NotFound/>;
  const client = data.clients.find(c => c.id === item.client_id); const records = data.calibrations.filter(c => c.equipment_id === item.id).sort((a,b) => b.calibrated_on.localeCompare(a.calibrated_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  const status = getStatus(item,data.calibrations,today);
  async function certificate(recordId:string) {
    const tab = window.open('about:blank','_blank'); if (tab) tab.opener = null;
    try { const url = await repo.certificate(recordId); if (tab) tab.location.href = url; else notify('Allow pop-ups to open the certificate.'); }
    catch (e) { tab?.close(); notify(e instanceof Error ? e.message : 'Unable to open certificate.'); }
  }
  return <><Link className="back-link" to="/equipment">← Equipment</Link><div className="page-heading detail-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>EQUIPMENT RECORD</div><h1>{item.name}</h1><p>Serial number {item.serial_number}</p></div>
    <div className="button-row"><button className="secondary" onClick={() => setQr(!qr)}><QrCode size={17}/> QR code</button>{canWrite && <><button className="secondary" onClick={() => open({kind:'equipment',id:item.id})}><Pencil size={16}/> Edit</button><button className="primary" disabled={Boolean(item.archived_at)} onClick={() => open({kind:'calibration',id:item.id})}><Plus size={17}/> Add calibration</button></>}</div></div>
    {qr && <section className="panel qr-panel"><QRCodeSVG value={new URL('#/equipment/'+item.id,window.location.href).href} size={132}/><div><h2>Equipment QR code</h2><p>Scan to open this record. Sign-in is required.</p><a className="text-link" href={window.location.href} target="_blank" rel="noreferrer">Open record <ExternalLink size={15}/></a></div></section>}
    <section className="panel detail-panel"><div className="panel-heading"><div className="detail-title"><EquipmentIcon item={item}/><h2>Equipment details</h2></div>{item.archived_at ? <span className="status status-archived"><span/>Archived</span> : <StatusBadge status={status}/>}</div>
      <dl className="detail-grid">{[['Client',client?.name],['Manufacturer',item.manufacturer],['Model',item.model],['Serial number',item.serial_number]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
      {canWrite && <div className="panel-footer"><button className="quiet-button" onClick={() => open({kind:'archive',id:item.id})}>{item.archived_at ? <RotateCcw size={15}/> : <Archive size={15}/>} {item.archived_at ? 'Restore equipment' : 'Archive equipment'}</button></div>}</section>
    <section className="panel history-panel"><div className="panel-heading"><div><h2>Calibration history</h2><p>Records are retained for traceability.</p></div></div>
      {records.length ? <div className="table-scroll"><table className="equipment-table"><thead><tr><th>Calibrated</th><th>Next due</th><th>Certificate</th><th>Record</th><th/></tr></thead><tbody>{records.map(c => <tr key={c.id}><td>{displayDate(c.calibrated_on)}</td><td>{displayDate(c.next_due_on)}</td><td>{c.certificate_number || '—'}</td><td>{c.voided_at ? <span className="status status-archived">Voided</span> : <span className="status status-active"><span/>Valid</span>}</td><td><div className="button-row">{c.file_path && <button className="secondary" onClick={() => void certificate(c.id)}><FileText size={15}/> PDF</button>}{canWrite && !c.voided_at && <button className="quiet-button" onClick={() => open({kind:'void',id:c.id})}>Void</button>}</div>{c.void_reason && <small>{c.void_reason}</small>}</td></tr>)}</tbody></table></div> : <Empty title="No calibration records" description="Calibration history will appear here when records are added."/>}
    </section></>;
}
export function NotFound() { return <div className="panel"><Empty title="Record not found" description="This page may be unavailable to your account." action={<Link className="primary" to="/">Back to dashboard</Link>}/></div>; }
