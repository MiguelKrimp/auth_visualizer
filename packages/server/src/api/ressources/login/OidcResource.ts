import { randomBytes } from 'node:crypto';

import type { OidcSteps } from '@auth-visualizer/common';
import { parse } from 'cookie';
import type { Express, Response } from 'express';

import { EnvironmentVars } from '../../../Environment';
import { JWTAge, JWTService } from '../../../services/JWTService';
import {
  beginOidc,
  callback,
  exchange,
  localIdentity,
  oidcEnabled,
  receiveCallback,
} from '../../../services/OidcService';
import { interactive, reply } from '../InteractiveResource';

const cookieName = 'oidc_binding';
const cookieOptions = {
  httpOnly: true,
  secure: callback?.protocol === 'https:',
  sameSite: 'lax' as const,
  path: '/oidc/callback',
};

function finish(res: Response, receipt?: string) {
  const nonce = randomBytes(18).toString('base64');
  const target = new URL(EnvironmentVars.clientOrigin).origin;
  res.set({
    'Content-Security-Policy':
      "default-src 'none'; frame-ancestors 'none'; script-src 'nonce-" + nonce + "'",
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  // Only an opaque single-use receipt crosses the window boundary.
  res.type('html')
    .send(`<!doctype html><title>Auth Visualizer</title><p>You can close this window.</p>
 <script nonce="${nonce}">history.replaceState(null,'','/oidc/callback');
 window.opener?.postMessage(${JSON.stringify({ type: 'oidc-complete', receipt })},${JSON.stringify(target)});</script>`);
}

export function registerOidc(app: Express) {
  if (!oidcEnabled) return;
  app.get('/oidc/start', async (_req, res) => {
    try {
      const { url, binding } = await beginOidc();
      res.cookie(cookieName, binding, { ...cookieOptions, maxAge: 300000 });
      res.set('Cache-Control', 'no-store').redirect(url.href);
    } catch {
      finish(res);
    }
  });
  app.get('/oidc/callback', (req, res) => {
    const receipt = receiveCallback(req.originalUrl, parse(req.headers.cookie ?? '')[cookieName]);
    res.clearCookie(cookieName, cookieOptions);
    finish(res, receipt);
  });
  app.post(
    '/oidc/complete',
    interactive<OidcSteps>([], async (req, spy) => {
      const receipt = req.body?.receipt;
      if (typeof receipt !== 'string') return reply('Missing sign-in receipt', 400);
      // Redeem before the first teaching pause, while the provider code is still valid.
      const identity = await exchange(receipt).catch(() => null);
      if (!identity) return reply('Sign-in expired or rejected. Start again.', 401);
      await spy.step('OidcCallback', { stateChecked: true });
      await spy.step('OidcExchange', { grant: 'authorization_code', pkce: 'S256' });
      await spy.step('OidcVerified', {
        issuer: identity.issuer,
        signatureChecked: true,
        nonceChecked: true,
      });
      if (identity.expires * 1000 <= Date.now()) return reply('Identity expired', 401);
      const username = await localIdentity(identity.issuer, identity.subject);
      await spy.step('OidcSession', { linked: true });
      if (identity.expires * 1000 <= Date.now()) return reply('Identity expired', 401);
      return reply(JWTService.createToken(JWTService.createLoginClaims(username), JWTAge.Short));
    }),
  );
}
