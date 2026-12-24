import type { StepIDs } from './authflow/steps/StepIDs';

export type RunResult = { status: number; body: unknown };
export type Progress = { run: string; sequence: number; name: StepIDs; data: unknown };

export interface ServerToClientEvents {
  sessionId: (sessionId: string) => void;
  pause: (step: Progress) => void;
  result: (result: RunResult & { run: string }) => void;
}

export interface ClientToServerEvents {
  begin: (run: string, manual: boolean, acknowledge: (accepted: boolean) => void) => void;
  resume: (run: string, sequence: number) => void;
  abort: (run: string) => void;
}
