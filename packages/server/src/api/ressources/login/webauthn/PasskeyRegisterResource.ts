import { PasskeyRegisterSteps } from '@auth-visualizer/common/authflow/steps/resources/PasskeyRegisterSteps';
import { RegistrationResponseJSON } from '@simplewebauthn/server';
import { Express } from 'express';

import DataSource from '../../../../database/DataSource';
import {
  Authenticator as StoredAuthenticator,
  authenticatorRepository,
} from '../../../../database/entities/Authenticator';
import { User } from '../../../../database/entities/User';
import { JWTAge, JWTAudience, JWTService } from '../../../../services/JWTService';
import { PasskeyService } from '../../../../services/PasskeyService';
import { Authenticator } from '../../../middleware/authentication/Authenticator';
import { BasicAuthenticator } from '../../../middleware/authentication/BasicAuthenticator';
import { JWTAuthenticator } from '../../../middleware/authentication/JWTAuthenticator';
import { InteractiveResource, reply } from '../../InteractiveResource';

export class PasskeyRegisterResource extends InteractiveResource<PasskeyRegisterSteps> {
  getPath(): string {
    return '/login/webauthn/register';
  }

  getAuthenticators(): Authenticator[] {
    return [new BasicAuthenticator(), new JWTAuthenticator()];
  }

  bind(app: Express): void {
    app.get(
      this.getPath(),
      this.injectSpySession(async (req, spy) => {
        const username = req.principal?.username;

        if (!username) {
          return reply('Unauthorized', 401);
        }

        const registrationOptions =
          await PasskeyService.getInstance().createRegistrationOptions(username);

        const claims = {
          sub: username,
          aud: JWTAudience.PasskeyRegistration,
          created: req.principal!.createdAt.getTime(),
          challenge: registrationOptions.challenge,
        };
        const token = JWTService.createToken(claims, JWTAge.Short);

        await spy.step('CreateRegistrationOptions', {
          options: registrationOptions,
          tokenClaims: claims,
        });

        return reply({ options: registrationOptions, token });
      }),
    );

    app.post(
      this.getPath(),
      this.injectSpySession(async (req, spy) => {
        const { token } = req.body;
        const registrationResponse = req.body.response as RegistrationResponseJSON;

        if (!token || !registrationResponse) {
          return reply('Token and registration response are required', 400);
        }

        const decodedToken = JWTService.verifyToken(token, JWTAge.Short);
        await spy.step('VerifiedRegisterToken', { tokenClaims: decodedToken });
        if (
          decodedToken.aud !== JWTAudience.PasskeyRegistration ||
          !decodedToken.challenge ||
          !decodedToken.sub ||
          req.principal?.username !== decodedToken.sub ||
          req.principal.createdAt.getTime() !== decodedToken.created
        ) {
          return reply('Invalid token', 400);
        }

        const registrationResult = await PasskeyService.getInstance().verifyRegistration(
          decodedToken.challenge,
          registrationResponse,
        );

        await spy.step('VerifyRegisterChallenge', {
          verified: registrationResult.verified,
          verificationResult: registrationResult,
        });

        if (!registrationResult.verified) {
          return reply('Registration verification failed', 400);
        }

        const authenticator = authenticatorRepository().create({
          id: registrationResult.registrationInfo.credential.id,
          publicKey: registrationResult.registrationInfo.credential.publicKey,
          counter: registrationResult.registrationInfo.credential.counter,
          user: {
            username: decodedToken.sub,
          },
        });

        const registered = await DataSource.transaction(async (manager) => {
          const owner = await manager.findOne(User, {
            where: { username: decodedToken.sub! },
            lock: { mode: 'pessimistic_read' },
          });
          if (!owner || owner.createdAt.getTime() !== decodedToken.created) return false;
          JWTService.verifyToken(token, JWTAge.Short);
          await manager.insert(StoredAuthenticator, authenticator);
          return true;
        });
        if (!registered) return reply('Account changed. Please restart.', 409);

        await spy.step('SaveAuthenticator', {
          userId: decodedToken.sub,
          authenticatorId: registrationResult.registrationInfo.credential.id,
        });

        const loginToken = JWTService.createToken(
          JWTService.createLoginClaims(req.principal),
          JWTAge.Short,
        );
        return reply(loginToken);
      }),
    );
  }
}
