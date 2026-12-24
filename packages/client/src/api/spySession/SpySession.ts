import type { ClientToServerEvents, ServerToClientEvents } from '@auth-visualizer/common';
import type { StepIDs } from '@auth-visualizer/common/authflow/steps/StepIDs';
import { io, type Socket } from 'socket.io-client';

import { REST_HOST } from '../host';

type SpyingSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export class SpySession {
  constructor(
    readonly sessionId: string,
    private socket: SpyingSocket,
  ) {}

  configure(doSpy: boolean) {
    this.socket.emit('config', { doSpy });
  }

  onPause(listener: ServerToClientEvents['pause']) {
    this.socket.on('pause', listener);
    return () => this.socket.off('pause', listener);
  }

  resume(name: StepIDs) {
    this.socket.emit('resume', name);
  }
  abort() {
    if (this.socket.connected) this.socket.emit('abort');
  }
}

export function connectSession(update: (session: SpySession | null) => void) {
  const socket: SpyingSocket = io(REST_HOST + '/spy', { transports: ['websocket', 'polling'] });
  socket.on('sessionId', (id) => update(new SpySession(id, socket)));
  socket.on('disconnect', () => update(null));
  socket.on('connect_error', () => update(null));
  return () => {
    socket.removeAllListeners();
    socket.disconnect();
  };
}
