import { type RunResult, SPY_SESSION_HEADER } from '@auth-visualizer/common';
import type { ValidAuthSteps } from '@auth-visualizer/common/authflow/steps/AuthSteps';
import type { Request, RequestHandler } from 'express';
import { JsonWebTokenError } from 'jsonwebtoken';

import { authenticate } from '../middleware/authentication/AuthenticationMiddleware';
import type { Authenticator } from '../middleware/authentication/Authenticator';
import { type ISpySession, NOOPSpySession } from '../spySession/SpySession';
import { SpySessionBroker } from '../spySession/SpySessionBroker';
import { SecuredResource } from './SecuredResource';

export function reply(body: unknown, status = 200): RunResult {
  return { status, body };
}

export function interactive<T extends ValidAuthSteps>(
  auth: Authenticator[],
  handle: (req: Request, spy: ISpySession<T>) => Promise<RunResult>,
): RequestHandler {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const task = async (spy: ISpySession) => {
      try {
        await authenticate(req, auth, spy);
      } catch {
        return reply('Invalid username, password or token', 401);
      }
      try {
        return await handle(req, spy);
      } catch (error) {
        if (error instanceof JsonWebTokenError) return reply('Invalid or expired token', 401);
        throw error;
      }
    };
    const id = req.get(SPY_SESSION_HEADER);
    if (id !== undefined) {
      const session = SpySessionBroker.getInstance().getSession(id);
      if (!session) {
        res.status(409).send('Spy session expired');
        return;
      }
      const run = session.reserve(task);
      if (!run) {
        res.status(409).send('A flow is already active');
        return;
      }
      res.status(202).json({ run });
      return;
    }
    const result = await task(new NOOPSpySession());
    if (result.status === 401 && auth.length)
      res.set(
        'WWW-Authenticate',
        auth.map((a) => a.getAuthenticateHeader()),
      );
    if (typeof result.body === 'string') res.type('text');
    res.status(result.status).send(result.body);
  };
}
export abstract class InteractiveResource<T extends ValidAuthSteps> extends SecuredResource {
  protected injectSpySession(handler: (req: Request, spy: ISpySession<T>) => Promise<RunResult>) {
    return interactive(this.getAuthenticators(), handler);
  }
}
