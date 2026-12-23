import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { validPdf } from '../_shared/pdf.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const bearer = req.headers.get('Authorization') || '';
  if (!bearer.startsWith('Bearer ')) return reply({ error: 'Sign in required' }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: bearer } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: auth, error: authError } = await admin.auth.getUser(bearer.slice(7));
  if (authError || !auth.user) return reply({ error: 'Invalid session' }, 401);
  try {
    if (Number(req.headers.get('content-length') || 0) > 5308416) return reply({ error: 'File exceeds 5 MB' }, 413);
    const form = await req.formData();
    const action = String(form.get('action') || '');
    if (action === 'sign') {
      const id = String(form.get('id') || '');
      if (!uuid.test(id)) return reply({ error: 'Invalid record' }, 400);
      const { data: record, error } = await userClient.from('calibrations').select('file_path').eq('id', id).maybeSingle();
      if (error || !record?.file_path) return reply({ error: 'Certificate unavailable' }, 404);
      const { data, error: signError } = await admin.storage.from('certificates').createSignedUrl(record.file_path, 60);
      if (signError || !data) return reply({ error: 'Unable to open certificate' }, 500);
      return reply({ url: data.signedUrl });
    }
    if (action !== 'create') return reply({ error: 'Unknown action' }, 400);
    const lab = String(form.get('laboratory_id') || '');
    const equipment = String(form.get('equipment_id') || '');
    if (!uuid.test(lab) || !uuid.test(equipment)) return reply({ error: 'Invalid identifiers' }, 400);
    const { data: member } = await userClient.from('memberships').select('role,laboratory_id').eq('user_id', auth.user.id).maybeSingle();
    if (!member || member.laboratory_id !== lab || !['owner','staff'].includes(member.role)) return reply({ error: 'Not authorized' }, 403);
    const { data: item } = await userClient.from('equipment').select('id,archived_at').eq('id', equipment).eq('laboratory_id', lab).maybeSingle();
    if (!item || item.archived_at) return reply({ error: 'Equipment unavailable' }, 404);
    const file = form.get('file');
    let path: string | null = null;
    if (file !== null) {
      if (!(file instanceof File) || !validPdf(file.size, file.type, new Uint8Array(await file.slice(0,5).arrayBuffer()))) {
        return reply({ error: 'Choose a PDF up to 5 MB' }, 400);
      }
      path = lab + '/' + equipment + '/' + crypto.randomUUID() + '.pdf';
      const { error } = await admin.storage.from('certificates').upload(path, file, { contentType: 'application/pdf', upsert: false });
      if (error) return reply({ error: 'Upload failed' }, 500);
    }
    const { data: id, error } = await admin.rpc('commit_calibration', {
      p_actor: auth.user.id, p_lab: lab, p_equipment: equipment,
      p_calibrated: String(form.get('calibrated_on') || ''),
      p_due: String(form.get('next_due_on') || '') || null,
      p_number: String(form.get('certificate_number') || '') || null,
      p_notes: String(form.get('notes') || '') || null, p_path: path,
    });
    if (error) {
      // Check the database before cleanup so an ambiguous response cannot delete a linked file.
      if (path) {
        const { data: linked, error: checkError } = await admin.from('calibrations').select('id').eq('file_path', path).maybeSingle();
        if (!checkError && !linked) await admin.storage.from('certificates').remove([path]);
      }
      return reply({ error: 'Record could not be saved. Check dates and equipment.' }, 400);
    }
    return reply({ id });
  } catch {
    return reply({ error: 'Request could not be completed' }, 500);
  }
});
