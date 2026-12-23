import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { useWorkspace, type ModalState } from './context';
import { validateDates } from './domain';

export function WorkspaceModal({modal}:{modal:ModalState}) {
  const {data,repo,today,demo,close,open,execute} = useWorkspace();
  const [error,setError] = useState(''); const [busy,setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const client = modal.kind === 'client' ? data.clients.find(c => c.id === modal.id) : undefined;
  const item = (modal.kind === 'equipment' || modal.kind === 'archive' || modal.kind === 'calibration') ? data.equipment.find(e => e.id === modal.id) : undefined;
  const titles = {
    client:client ? 'Edit client' : 'Add client', equipment:item ? 'Edit equipment' : 'Add equipment',
    calibration:'Add calibration', void:'Void calibration', archive:item?.archived_at ? 'Restore equipment' : 'Archive equipment'
  };
  const title = titles[modal.kind];
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = dialog.current; root?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    const handle = (e:KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) close();
      if (e.key === 'Tab' && root) {
        const nodes = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'));
        if (!nodes.length) return;
        if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length-1].focus(); }
        else if (!e.shiftKey && document.activeElement === nodes[nodes.length-1]) { e.preventDefault(); nodes[0].focus(); }
      }
    };
    document.addEventListener('keydown',handle); return () => { document.removeEventListener('keydown',handle); previous?.focus(); };
  },[busy,close]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(''); setBusy(true); const f = new FormData(e.currentTarget);
    const value = (key:string) => String(f.get(key) || '').trim();
    const optional = (key:string) => value(key) || null;
    try {
      if (modal.kind === 'client') {
        if (!value('name')) throw new Error('Enter a client name.');
        await execute(() => repo.saveClient({name:value('name'),contact_email:optional('contact_email')},modal.id),client ? 'Client updated.' : 'Client added.');
      } else if (modal.kind === 'equipment') {
        if (!value('name') || !value('serial_number') || !value('client_id')) throw new Error('Name, client and serial number are required.');
        await execute(() => repo.saveEquipment({name:value('name'),client_id:value('client_id'),serial_number:value('serial_number'),manufacturer:optional('manufacturer'),model:optional('model')},modal.id),item ? 'Equipment updated.' : 'Equipment added.');
      } else if (modal.kind === 'calibration') {
        const problem = validateDates(value('calibrated_on'),optional('next_due_on'),today); if (problem) throw new Error(problem);
        const candidate = f.get('file'); const file = candidate instanceof File && candidate.size ? candidate : null;
        if (file) {
          if (file.size > 5242880 || file.type !== 'application/pdf' || await file.slice(0,5).text() !== '%PDF-') throw new Error('Choose a valid PDF up to 5 MB.');
        }
        await execute(() => repo.addCalibration(modal.id,{calibrated_on:value('calibrated_on'),next_due_on:optional('next_due_on'),certificate_number:optional('certificate_number'),notes:optional('notes'),file}), 'Calibration added.');
      } else if (modal.kind === 'void') {
        if (!value('reason')) throw new Error('Enter a reason for voiding this record.');
        await execute(() => repo.voidCalibration(modal.id,value('reason')), 'Calibration voided.');
      } else if (modal.kind === 'archive') {
        await execute(() => repo.archive(modal.id,!item?.archived_at),item?.archived_at ? 'Equipment restored.' : 'Equipment archived.');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save.'); } finally { setBusy(false); }
  }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) close(); }}><div className="modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={close}><X size={19}/></button></div>
    <form onSubmit={submit}><div className="modal-body">
      {modal.kind === 'client' && <><label>Organization name<input name="name" defaultValue={client?.name} required maxLength={160}/></label><label>Contact email<input name="contact_email" type="email" defaultValue={client?.contact_email || ''}/></label></>}
      {modal.kind === 'equipment' && <><label>Equipment name<input name="name" defaultValue={item?.name} required maxLength={160}/></label>
        <label>Client<select name="client_id" required defaultValue={item?.client_id || ''}><option value="" disabled>Select a client</option>{data.clients.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
        {!data.clients.length && <button type="button" className="text-link" onClick={() => open({kind:'client'})}>Add a client first</button>}
        <div className="form-grid"><label>Manufacturer<input name="manufacturer" defaultValue={item?.manufacturer || ''}/></label><label>Model<input name="model" defaultValue={item?.model || ''}/></label></div>
        <label>Serial number<input name="serial_number" defaultValue={item?.serial_number || ''} required/></label>
        {item && <p className="form-hint">Changing the client preserves the original client on existing calibration records.</p>}</>}
      {modal.kind === 'calibration' && <><p className="form-hint">{item?.name}</p><div className="form-grid"><label>Calibrated on<input name="calibrated_on" type="date" max={today} defaultValue={today} required/></label><label>Next due on<input name="next_due_on" type="date"/></label></div>
        <label>Certificate number<input name="certificate_number"/></label><label>Notes<textarea name="notes" rows={3}/></label>
        <label>Certificate PDF<input name="file" type="file" accept="application/pdf,.pdf" disabled={demo}/></label><p className="form-hint">{demo ? 'Connect Supabase to upload certificates.' : 'PDF only, up to 5 MB.'}</p></>}
      {modal.kind === 'void' && <><div className="warning"><AlertTriangle size={18}/> This record will remain in the audit history and no longer affect status.</div><label>Reason<textarea name="reason" required rows={3}/></label></>}
      {modal.kind === 'archive' && <p>{item?.archived_at ? 'Restore this equipment to the active register?' : 'Archive this equipment? Its calibration history will be retained.'}</p>}
      {error && <div className="error-box" role="alert">{error}</div>}
    </div><div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy || (modal.kind === 'equipment' && !data.clients.length)}>{busy ? 'Saving…' : modal.kind === 'void' ? 'Void record' : modal.kind === 'archive' ? (item?.archived_at ? 'Restore' : 'Archive') : 'Save'}</button></div></form>
  </div></div>;
}
