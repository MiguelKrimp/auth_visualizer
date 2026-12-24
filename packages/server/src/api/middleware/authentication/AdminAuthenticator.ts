import type { Request } from 'express';

import { userRepository } from '../../../database/entities/User';
import { JWTAge, JWTAudience, JWTService } from '../../../services/JWTService';
import { Authenticator } from './Authenticator';

export class AdminAuthenticator extends Authenticator {
  handlesAuthentication(req: Request) {
    return !!req.get('authorization')?.startsWith('Bearer ');
  }
  async authenticate(req: Request) {
    const payload = JWTService.verifyToken(req.get('authorization')!.slice(7), JWTAge.Short);
    if (payload.aud !== JWTAudience.Admin || !payload.sub) throw new Error('Invalid admin session');
    const user = await userRepository().findOneBy({ username: payload.sub });
    if (!user || user.createdAt.getTime() !== payload.created) throw new Error('Account changed');
    return user;
  }
  getAuthenticateHeader() {
    return 'Bearer';
  }
}
