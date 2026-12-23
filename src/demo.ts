import { addDays, labToday, type Workspace } from './domain';
export function makeDemo(): Workspace {
  const today = labToday('UTC');
  const lab = '00000000-0000-4000-8000-000000000001';
  const names = ['Northstar Manufacturing', 'Apex Instruments', 'Meridian Energy', 'Atlas Medical'];
  const clients = names.map((name,i) => ({id: '10000000-0000-4000-8000-00000000000' + (i+1), laboratory_id:lab,name,contact_email:'quality@example.com',created_at:today+'T09:00:00Z'}));
  const items = [
    ['Digital Pressure Gauge','Fluke','700G','PG-20481',0,-5],
    ['Precision Thermometer','Testo','735-2','TH-10932',1,12],
    ['Torque Wrench','Norbar','Pro 200','TW-35017',0,65],
    ['Digital Multimeter','Keysight','34461A','DM-88214',2,94],
    ['Temperature Calibrator','Fluke','9144','TC-10288',3,23],
    ['Pressure Transmitter','WIKA','A-10','PT-67201',2,-2],
    ['Caliper','Mitutoyo','500-196','CL-22014',1,120],
    ['Reference Manometer','Druck','DPI 610','RM-91340',3,45]
  ] as const;
  const equipment = items.map(([name,manufacturer,model,serial_number,client],i) => ({
    id:'20000000-0000-4000-8000-00000000000'+(i+1),laboratory_id:lab,client_id:clients[client].id,name,manufacturer,model,serial_number,archived_at:null,updated_at:today+'T09:00:00Z',created_at:today+'T09:00:00Z'
  }));
  const calibrations = items.map((item,i) => ({
    id:'30000000-0000-4000-8000-00000000000'+(i+1),laboratory_id:lab,equipment_id:equipment[i].id,client_id:equipment[i].client_id,
    calibrated_on:addDays(today,item[5]-365),next_due_on:addDays(today,item[5]),certificate_number:'CF-2026-0'+(i+1),notes:null,file_path:null,created_by:'40000000-0000-4000-8000-000000000001',created_at:today+'T09:00:00Z',voided_at:null,void_reason:null
  }));
  return {laboratory:{id:lab,name:'Precision Calibration Lab',timezone:'UTC'},membership:{id:'50000000-0000-4000-8000-000000000001',laboratory_id:lab,user_id:'40000000-0000-4000-8000-000000000001',role:'owner',client_id:null},clients,equipment,calibrations};
}
const KEY = 'calibraflow-demo-v1';
export function readDemo(): Workspace { try { const stored = localStorage.getItem(KEY); return stored ? JSON.parse(stored) : makeDemo(); } catch { return makeDemo(); } }
export function saveDemo(data: Workspace) { localStorage.setItem(KEY, JSON.stringify(data)); }
