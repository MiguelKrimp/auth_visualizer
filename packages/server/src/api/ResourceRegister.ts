import { Express } from 'express';

import { LoggingService } from '../services/LoggingService';
import { oidcEnabled } from '../services/OidcService';
import { totpEnabled } from '../services/TotpService';
import { registerAdmin } from './ressources/AdminResource';
import { CatPicResource } from './ressources/documents/catpics/CatPicResource';
import { JWTLoginResource } from './ressources/login/jwt/JWTLoginResource';
import { registerOidc } from './ressources/login/OidcResource';
import { registerTotp } from './ressources/login/TotpResource';
import { PasskeyLoginResource } from './ressources/login/webauthn/PasskeyLoginResource';
import { PasskeyRegisterResource } from './ressources/login/webauthn/PasskeyRegisterResource';
import { SecuredResource } from './ressources/SecuredResource';
import { UserResource } from './ressources/users/UserResource';

const Logger = LoggingService.withName('ResourceRegister');

export function registerResources(app: Express): void {
  registerTotp(app);
  registerAdmin(app);
  registerOidc(app);
  app.get('/features', (_req, res) => {
    res.json({ totp: totpEnabled, oidc: oidcEnabled });
  });
  const resources: SecuredResource[] = [
    new JWTLoginResource(),
    new PasskeyRegisterResource(),
    new PasskeyLoginResource(),
    new CatPicResource(),
    new UserResource(),
  ];

  resources.forEach((r) => register(app, r));
}

function register(app: Express, resource: SecuredResource): void {
  const path = resource.getPath();

  resource.bind(app);
  Logger.info(`Registered resource at path ${path}`);
}
