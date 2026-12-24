import { PasskeyRegisterSteps } from '@auth-visualizer/common/authflow/steps/resources/PasskeyRegisterSteps';
import { RegistrationResponseJSON } from '@simplewebauthn/server';
import { Express } from 'express';

import { authenticatorRepository } from '../../../../database/entities/Authenticator';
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
          req.principal?.username !== decodedToken.sub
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

        await authenticatorRepository().insert(authenticator);

        await spy.step('SaveAuthenticator', {
          userId: decodedToken.sub,
          authenticatorId: registrationResult.registrationInfo.credential.id,
        });

        const loginToken = JWTService.createToken(
          JWTService.createLoginClaims(decodedToken.sub),
          JWTAge.Short,
        );
        return reply(loginToken);
      }),
    );
  }
}
