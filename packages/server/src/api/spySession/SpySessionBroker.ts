import type { Socket } from 'socket.io';

import { SpySession } from './SpySession';

export class SpySessionBroker {
  private static instance = new SpySessionBroker();
  static getInstance() {
    return this.instance;
  }
  private sessions = new Map<string, SpySession>();
  createSession(socket: Socket) {
    const session = new SpySession(socket);
    this.sessions.set(session.id, session);
    socket.once('disconnect', () => this.sessions.delete(session.id));
    return session;
  }
  getSession(id: string) {
    return this.sessions.get(id);
  }
}
