import { PasskeyLoginSteps } from '@auth-visualizer/common/authflow/steps/resources/PasskeyLoginSteps';
import { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { Express } from 'express';

import { authenticatorRepository } from '../../../../database/entities/Authenticator';
import { JWTAge, JWTAudience, JWTService } from '../../../../services/JWTService';
import { PasskeyService } from '../../../../services/PasskeyService';
import { Authenticator } from '../../../middleware/authentication/Authenticator';
import { InteractiveResource, reply } from '../../InteractiveResource';

export class PasskeyLoginResource extends InteractiveResource<PasskeyLoginSteps> {
  getPath(): string {
    return '/login/webauthn';
  }

  getAuthenticators(): Authenticator[] {
    return [];
  }

  bind(app: Express): void {
    app.get(
      this.getPath(),
      this.injectSpySession(async (req, spy) => {
        const authenticationOptions =
          await PasskeyService.getInstance().createAuthenticationOptions();

        const claims = {
          aud: JWTAudience.PasskeyAuthentication,
          challenge: authenticationOptions.challenge,
        };

        const token = JWTService.createToken(claims, JWTAge.Short);

        await spy.step('CreateAuthenticationOptions', {
          options: authenticationOptions,
          tokenClaims: claims,
        });

        return reply({ options: authenticationOptions, token });
      }),
    );

    app.post(
      this.getPath(),
      this.injectSpySession(async (req, spy) => {
        const { token } = req.body;
        const challengeResponse = req.body.response as AuthenticationResponseJSON;

        if (!token || !challengeResponse?.response?.userHandle) {
          return reply('Token and challenge response are required', 400);
        }

        const decodedToken = JWTService.verifyToken(token, JWTAge.Short);
        await spy.step('VerifiedChallengeToken', { tokenClaims: decodedToken });
        if (decodedToken.aud !== JWTAudience.PasskeyAuthentication || !decodedToken.challenge) {
          return reply('Invalid token', 400);
        }

        const authenticatorId = challengeResponse.id;
        const username = Buffer.from(challengeResponse.response.userHandle, 'base64').toString(
          'utf-8',
        );
        const authenticator = await authenticatorRepository().findOne({
          where: {
            id: authenticatorId,
            user: {
              username,
            },
          },
          relations: ['user'],
        });

        await spy.step('LookupAuthenticator', {
          lookup: {
            id: authenticatorId,
            username,
          },
          authenticatorFound: !!authenticator,
        });
        if (!authenticator) {
          return reply('Authentication verification failed', 400);
        }

        const verificationResult = await PasskeyService.getInstance().verifyAuthentication(
          decodedToken.challenge,
          authenticator.counter,
          authenticator.publicKey,
          authenticator.id,
          challengeResponse,
        );

        await spy.step('VerifyLoginChallenge', {
          verified: verificationResult.verified,
          verificationResult,
        });

        if (!verificationResult.verified) {
          return reply('Authentication verification failed', 400);
        }

        JWTService.verifyToken(token, JWTAge.Short);
        const update = await authenticatorRepository().update(
          { id: authenticator.id, counter: authenticator.counter },
          { counter: verificationResult.authenticationInfo.newCounter },
        );
        if (!update.affected) return reply('Authenticator changed. Please restart.', 409);
        await spy.step('UpdateAuthenticatorCounter', {
          newCounter: authenticator.counter,
        });

        const loginToken = JWTService.createToken(
          JWTService.createLoginClaims(authenticator.user),
          JWTAge.Short,
        );
        return reply(loginToken);
      }),
    );
  }
}
