import {
  type ClientToServerEvents,
  type Progress,
  type ServerToClientEvents,
  SPY_SESSION_HEADER,
} from '@auth-visualizer/common';
import { io, type Socket } from 'socket.io-client';

import { REST_HOST } from '../host';
import { ResponseError, throwResponseError } from '../util';

type SpyingSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export class SpySession {
  constructor(
    readonly sessionId: string,
    private socket: SpyingSocket,
  ) {}

  async request<T>(
    path: string,
    init: RequestInit,
    signal: AbortSignal,
    manual: boolean,
    onStep: (step: Progress, resume: () => void) => void,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set(SPY_SESSION_HEADER, this.sessionId);
    const response = await fetch(REST_HOST + path, { ...init, headers, signal });
    if (response.status !== 202) await throwResponseError(response);
    const { run } = (await response.json()) as { run: string };
    signal.throwIfAborted();
    if (!this.socket.connected) throw new Error('Connection lost');
    return new Promise<T>((resolve, reject) => {
      const progress: ServerToClientEvents['pause'] = (step) => {
        if (step.run === run) onStep(step, () => this.socket.emit('resume', run, step.sequence));
      };
      const result: ServerToClientEvents['result'] = (message) => {
        if (message.run !== run) return;
        cleanup();
        const { body, status } = message;
        if (status >= 400) {
          reject(
            new ResponseError(
              'HTTP ' + status,
              typeof body === 'string' ? body : JSON.stringify(body),
            ),
          );
        } else resolve(body as T);
      };
      const cancel = () => {
        cleanup();
        if (this.socket.connected) this.socket.emit('abort', run);
        reject(new Error('Flow interrupted'));
      };
      const cleanup = () => {
        this.socket.off('pause', progress).off('result', result).off('disconnect', cancel);
        signal.removeEventListener('abort', cancel);
      };
      this.socket.on('pause', progress).on('result', result).on('disconnect', cancel);
      signal.addEventListener('abort', cancel, { once: true });
      // Register listeners before the server may produce its first event.
      // A slow 202 response may arrive after the server has already released the reservation.
      this.socket.timeout(10000).emit('begin', run, manual, (error, accepted) => {
        if (error || !accepted) {
          cleanup();
          if (error && this.socket.connected) this.socket.emit('abort', run);
          reject(new Error('Flow could not start. Please restart.'));
        }
      });
    });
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
