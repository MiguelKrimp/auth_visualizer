import { randomUUID } from 'node:crypto';

import type {
  ClientToServerEvents,
  RunResult,
  ServerToClientEvents,
} from '@auth-visualizer/common';
import type { ValidAuthSteps } from '@auth-visualizer/common/authflow/steps/AuthSteps';
import type { StepIDs } from '@auth-visualizer/common/authflow/steps/StepIDs';
import type { Socket } from 'socket.io';

export interface ISpySession<T extends ValidAuthSteps = ValidAuthSteps> {
  step<K extends keyof T & StepIDs>(name: K, data: T[K]['data']): Promise<void>;
}
export class NOOPSpySession implements ISpySession {
  async step() {}
}
type SpySocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type Task = (spy: ISpySession) => Promise<RunResult>;

// A fresh object per request keeps late continuations out of subsequent runs.
class Run implements ISpySession {
  readonly id = randomUUID();
  private sequence = 0;
  private pending?: () => void;
  private ended = false;
  private manual = true;
  private started = false;
  private timer: NodeJS.Timeout;
  constructor(
    private socket: SpySocket,
    private task: Task,
    private release: () => void,
    private timeout: number,
  ) {
    this.timer = setTimeout(() => this.cancel('Start expired'), Math.min(timeout, 30000));
  }

  async begin(manual: boolean) {
    if (this.ended || this.started) return;
    this.started = true;
    this.manual = manual;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.cancel('Flow expired. Start a new run.'), this.timeout);
    try {
      this.finish(await this.task(this));
    } catch {
      this.finish({ status: 500, body: 'Flow failed' });
    }
  }

  async step(name: StepIDs, data: unknown) {
    if (this.ended) throw new Error('Run ended');
    this.socket.emit('pause', { run: this.id, sequence: ++this.sequence, name, data });
    if (this.manual)
      await new Promise<void>((resolve) => {
        this.pending = resolve;
      });
    if (this.ended) throw new Error('Run ended');
  }

  resume(sequence: number) {
    if (sequence !== this.sequence) return;
    const pending = this.pending;
    this.pending = undefined;
    pending?.();
  }

  cancel(reason: string) {
    this.finish({ status: 408, body: reason });
  }

  private finish(result: RunResult) {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.resume(this.sequence);
    this.release();
    if (this.socket.connected) this.socket.emit('result', { ...result, run: this.id });
  }
}

export class SpySession {
  readonly id = randomUUID();
  private run?: Run;
  constructor(
    private socket: SpySocket,
    private timeout = 15 * 60_000,
  ) {
    socket.emit('sessionId', this.id);
    socket.on('begin', (id, manual, acknowledge) => {
      const current = this.run;
      const accepted = !!current && current.id === id;
      if (typeof acknowledge === 'function') acknowledge(accepted);
      if (accepted) void current.begin(manual !== false);
    });
    socket.on('resume', (id, sequence) => {
      if (this.run && this.run.id === id) this.run.resume(sequence);
    });
    socket.on('abort', (id) => {
      if (this.run && this.run.id === id) this.run.cancel('Flow aborted');
    });
    socket.on('disconnect', () => this.run?.cancel('Disconnected'));
  }
  reserve(task: Task) {
    if (this.run) return;
    this.run = new Run(
      this.socket,
      task,
      () => {
        this.run = undefined;
      },
      this.timeout,
    );
    return this.run.id;
  }
}
