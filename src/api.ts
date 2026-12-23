import { createClient } from '@supabase/supabase-js';
import type { Calibration, Client, Equipment, Workspace } from './domain';
export const configured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
export const incompleteConfig = Boolean(import.meta.env.VITE_SUPABASE_URL) !== Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
export const supabase = configured ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) : null;
export type ClientInput = Pick<Client, 'name' | 'contact_email'>;
export type EquipmentInput = Pick<Equipment, 'client_id' | 'name' | 'manufacturer' | 'model' | 'serial_number'>;
export interface CalibrationInput { calibrated_on: string; next_due_on: string | null; certificate_number: string | null; notes: string | null; file: File | null }
export interface Repository {
  saveClient(input: ClientInput, id?: string): Promise<void>;
  saveEquipment(input: EquipmentInput, id?: string): Promise<void>;
  archive(id: string, archived: boolean): Promise<void>;
  addCalibration(equipmentId: string, input: CalibrationInput): Promise<void>;
  voidCalibration(id: string, reason: string): Promise<void>;
  certificate(id: string): Promise<string>;
}
function check(error: { message: string } | null) { if (error) throw new Error(error.message); }
async function fetchAll<T>(page: (from:number,to:number) => PromiseLike<{data:unknown[] | null; error:{message:string} | null}>): Promise<T[]> {
  const rows:T[] = [];
  for (let start = 0;; start += 1000) {
    const {data,error} = await page(start,start+999); check(error);
    const batch = (data || []) as T[]; rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}
export async function loadWorkspace(): Promise<Workspace> {
  const db = supabase!;
  const { data: auth, error: authError } = await db.auth.getUser(); check(authError);
  if (!auth.user) throw new Error('Please sign in.');
  const { data: membership, error: memberError } = await db.from('memberships').select('*').eq('user_id', auth.user.id).single(); check(memberError);
  if (!membership) throw new Error('Your account has no laboratory membership. Contact your administrator.');
  const lab = membership.laboratory_id;
  const [l,c,e,k] = await Promise.all([
    db.from('laboratories').select('*').eq('id', lab).single(),
    fetchAll<Client>((from,to) => db.from('clients').select('*').eq('laboratory_id', lab).order('name').order('id').range(from,to)),
    fetchAll<Equipment>((from,to) => db.from('equipment').select('*').eq('laboratory_id', lab).order('name').order('id').range(from,to)),
    fetchAll<Calibration>((from,to) => db.from('calibrations').select('*').eq('laboratory_id', lab).order('calibrated_on', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false }).range(from,to))
  ]);
  check(l.error);
  return { laboratory: l.data, membership, clients:c, equipment:e, calibrations:k } as Workspace;
}
export function liveRepository(lab: string): Repository {
  const db = supabase!;
  async function invoke(form: FormData) {
    const { data, error } = await db.functions.invoke('certificates', { body: form });
    if (error) {
      let message = 'Certificate service unavailable.';
      try { const body = await (error as unknown as { context: Response }).context.json(); if (body.error) message = body.error; } catch { /* Keep safe message. */ }
      throw new Error(message);
    }
    return data;
  }
  return {
    async saveClient(input,id) {
      const result = id ? await db.from('clients').update(input).eq('id',id).eq('laboratory_id',lab) : await db.from('clients').insert({ ...input, laboratory_id:lab });
      check(result.error);
    },
    async saveEquipment(input,id) {
      const result = id ? await db.from('equipment').update(input).eq('id',id).eq('laboratory_id',lab) : await db.from('equipment').insert({ ...input, laboratory_id:lab });
      check(result.error);
    },
    async archive(id, archived) { const { error } = await db.from('equipment').update({ archived_at:archived ? new Date().toISOString() : null }).eq('id',id).eq('laboratory_id',lab); check(error); },
    async addCalibration(id,input) {
      const form = new FormData(); form.set('action','create'); form.set('laboratory_id',lab); form.set('equipment_id',id);
      for (const field of ['calibrated_on','next_due_on','certificate_number','notes'] as const) if (input[field]) form.set(field,input[field]!);
      if (input.file) form.set('file',input.file);
      await invoke(form);
    },
    async voidCalibration(id, reason) { const { error } = await db.rpc('void_calibration', { p_id:id, p_reason:reason }); check(error); },
    async certificate(id) { const form = new FormData(); form.set('action','sign'); form.set('id',id); return (await invoke(form)).url; }
  };
}
export function demoRepository(get: () => Workspace, set: (data: Workspace) => void): Repository {
  const stamp = () => new Date().toISOString();
  return {
    async saveClient(input,id) {
      const w = structuredClone(get());
      if (id) w.clients = w.clients.map(c => c.id === id ? { ...c,...input } : c);
      else w.clients.push({ ...input,id:crypto.randomUUID(), laboratory_id:w.laboratory.id,created_at:stamp() });
      set(w);
    },
    async saveEquipment(input,id) {
      const w = structuredClone(get());
      if (w.equipment.some(e => e.id !== id && e.client_id === input.client_id && e.serial_number === input.serial_number)) throw new Error('This client already has equipment with that serial number.');
      if (id) w.equipment = w.equipment.map(e => e.id === id ? { ...e,...input,updated_at:stamp() } : e);
      else w.equipment.push({ ...input,id:crypto.randomUUID(),laboratory_id:w.laboratory.id,archived_at:null,created_at:stamp(),updated_at:stamp() });
      set(w);
    },
    async archive(id,archived) { const w = structuredClone(get()); w.equipment = w.equipment.map(e => e.id === id ? { ...e,archived_at:archived ? stamp() : null,updated_at:stamp() } : e); set(w); },
    async addCalibration(id,input) {
      const w = structuredClone(get()); const e = w.equipment.find(x => x.id === id);
      if (!e || e.archived_at) throw new Error('Equipment unavailable.');
      if (input.file) throw new Error('PDF upload requires a connected Supabase project.');
      const record: Calibration = { id:crypto.randomUUID(), laboratory_id:w.laboratory.id,equipment_id:id,client_id:e.client_id,calibrated_on:input.calibrated_on,next_due_on:input.next_due_on,certificate_number:input.certificate_number,notes:input.notes,file_path:null,created_by:w.membership.user_id,created_at:stamp(),voided_at:null,void_reason:null };
      w.calibrations.push(record); set(w);
    },
    async voidCalibration(id,reason) {
      if (!reason.trim()) throw new Error('A reason is required.');
      const w = structuredClone(get()); w.calibrations = w.calibrations.map(c => c.id === id ? { ...c,voided_at:stamp(),void_reason:reason.trim() } : c); set(w);
    },
    async certificate(_id) { throw new Error('No PDF is attached in the demo.'); }
  };
}
