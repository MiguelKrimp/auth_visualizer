import type { TotpSteps } from '@auth-visualizer/common';
import type { Express } from 'express';

import DataSource from '../../../database/DataSource';
import { TotpFactor } from '../../../database/entities/TotpFactor';
import { JWTAge, JWTAudience, JWTService } from '../../../services/JWTService';
import { beginTotp, totpEnabled, verifyTotp } from '../../../services/TotpService';
import { BasicAuthenticator } from '../../middleware/authentication/BasicAuthenticator';
import { NOOPSpySession } from '../../spySession/SpySession';
import { randomPicture } from '../documents/catpics/CatPicResource';
import { interactive, reply } from '../InteractiveResource';

export function registerTotp(app: Express) {
  if (!totpEnabled) return;
  app.post(
    '/login/totp/start',
    interactive<TotpSteps>([], async (req, spy) => {
      // Never send the Basic teaching trace (including its decoded password) to this flow.
      const user = await new BasicAuthenticator()
        .authenticate(req, new NOOPSpySession())
        .catch(() => null);
      if (!user) return reply('Invalid credentials', 401);
      await spy.step('PasswordAccepted', { verified: true });
      const prompt = await beginTotp(user);
      await spy.step('TotpChallenge', { enrollment: !!prompt.qr, period: 30 });
      return reply(prompt);
    }),
  );
  app.post(
    '/login/totp/verify',
    interactive<TotpSteps>([], async (req, spy) => {
      const { challenge, code } = req.body ?? {};
      if (typeof challenge !== 'string' || typeof code !== 'string')
        return reply('Missing code or challenge', 400);
      const proof = await verifyTotp(challenge, code);
      if (!proof) {
        await spy.step('TotpVerified', { verified: false });
        return reply(
          'Invalid, expired or reused code. Restart with a fresh code. After five attempts, wait three minutes.',
          401,
        );
      }
      const token = JWTService.createToken(
        {
          aud: JWTAudience.TwoFactor,
          sub: proof.username,
          registration: proof.registration,
          amr: ['pwd', 'otp'],
        },
        JWTAge.Short,
      );
      await spy.step('TotpVerified', { verified: true });
      JWTService.verifyToken(token, JWTAge.Short);
      return reply(token);
    }),
  );
  app.get(
    '/documents/totp',
    interactive<TotpSteps>([], async (req, spy) => {
      const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
      if (!token) return reply('Two factors required', 401);
      const claims = JWTService.verifyToken(token, JWTAge.Short);
      if (
        claims.aud !== JWTAudience.TwoFactor ||
        !claims.sub ||
        !claims.registration ||
        !claims.amr?.includes('pwd') ||
        !claims.amr.includes('otp')
      )
        return reply('Two factors required', 401);
      await spy.step('TwoFactorsRequired', { factors: ['Password', 'TOTP'] });
      JWTService.verifyToken(token, JWTAge.Short);
      if (
        !(await DataSource.getRepository(TotpFactor).existsBy({
          username: claims.sub,
          registration: claims.registration,
        }))
      )
        return reply('Registration expired', 401);
      return randomPicture();
    }),
  );
}
