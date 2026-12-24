import { NextFunction, Request, Response } from 'express';

import { LoggingService } from '../../../services/LoggingService';

export const RequestLogger = LoggingService.withName('RequestLogger');

function logError(error: Error, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) return next(error);
  // Parser and database errors can carry the full request body or query parameters.
  const status = (error as { status?: number }).status;
  const code = status && status >= 400 && status < 500 ? status : 500;
  if (code === 500)
    RequestLogger.error({ kind: error.name, method: req.method, path: req.path }, 'Request failed');
  res.status(code).json({ error: code === 500 ? 'Request failed' : 'Invalid request' });
}

export { logError as ErrorLoggingMiddleware };
