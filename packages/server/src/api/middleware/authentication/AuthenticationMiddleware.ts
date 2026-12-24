import type { Request, RequestHandler } from 'express';

import { type ISpySession, NOOPSpySession } from '../../spySession/SpySession';
import type { Authenticator } from './Authenticator';

export async function authenticate(
  req: Request,
  authenticators: Authenticator[],
  spy: ISpySession,
) {
  if (!authenticators.length) return;
  const auth = authenticators.find((candidate) => candidate.handlesAuthentication(req));
  if (!auth) throw new Error('Missing credentials');
  req.principal = await auth.authenticate(req, spy);
}

// Management routes never attach to a teaching session.
export function protectedRoute(...authenticators: Authenticator[]): RequestHandler {
  return async (req, res, next) => {
    try {
      await authenticate(req, authenticators, new NOOPSpySession());
    } catch {
      res.status(401).send('Authentication failed');
      return;
    }
    next();
  };
}
