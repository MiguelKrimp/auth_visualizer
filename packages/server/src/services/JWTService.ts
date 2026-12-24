import jwt, { Jwt, JwtPayload } from 'jsonwebtoken';

import type { User } from '../database/entities/User';
import { EnvironmentVars } from '../Environment';

export class JWTService {
  static createLoginClaims(user: User): JwtPayload {
    const payload: JwtPayload = {
      sub: user.username,
      created: user.createdAt.getTime(),
      aud: JWTAudience.Login,
    };

    return payload;
  }

  static createToken(payload: JwtPayload, expiresIn: JWTAge): string {
    return jwt.sign(payload, EnvironmentVars.jwtSecret, {
      algorithm: 'HS256',
      issuer: 'auth-visualizer',
      expiresIn,
    });
  }

  static verifyToken(token: string, expiresIn: JWTAge): JwtPayload {
    const payload = jwt.verify(token, EnvironmentVars.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'auth-visualizer',
      complete: false,
      maxAge: expiresIn,
    });
    return typeof payload === 'string' ? JSON.parse(payload) : payload;
  }

  static decodeToken(token: string): Jwt | null {
    return jwt.decode(token, { complete: true });
  }
}

export enum JWTAge {
  Short = '5m', // 5 minutes
}

export enum JWTAudience {
  Login = 'auth-visualizer-login',
  Admin = 'auth-visualizer-admin',
  TwoFactor = 'auth-visualizer-totp',
  PasskeyRegistration = 'auth-visualizer-passkey-registration',
  PasskeyAuthentication = 'auth-visualizer-passkey-authentication',
}
