import { createContext, useContext } from 'react';
import type { Repository } from './api';
import type { Workspace } from './domain';
export type ModalState = { kind:'client'; id?:string } | { kind:'equipment'; id?:string } | { kind:'calibration'; id:string } | { kind:'void'; id:string } | { kind:'archive'; id:string };
export interface WorkspaceContextValue {
  data:Workspace; repo:Repository; today:string; canWrite:boolean; demo:boolean; preview:boolean;
  setPreview:(v:boolean)=>void; open:(m:ModalState)=>void; close:()=>void;
  execute:(fn:()=>Promise<void>, message:string)=>Promise<void>;
  notify:(message:string)=>void;
}
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
export function useWorkspace() { const ctx = useContext(WorkspaceContext); if (!ctx) throw new Error('Workspace unavailable'); return ctx; }
