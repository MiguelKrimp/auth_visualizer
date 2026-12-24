import { Express } from 'express';

import { catPicsRepository } from '../../../../database/entities/CatPics';
import { protectedRoute } from '../../../middleware/authentication/AuthenticationMiddleware';
import { Authenticator } from '../../../middleware/authentication/Authenticator';
import { BasicAuthenticator } from '../../../middleware/authentication/BasicAuthenticator';
import { JWTAuthenticator } from '../../../middleware/authentication/JWTAuthenticator';
import { assertAdmin } from '../../../middleware/authorization/assertAdmin';
import { upload } from '../../AdminResource';
import { interactive, reply } from '../../InteractiveResource';
import { SecuredResource } from '../../SecuredResource';

export class CatPicResource extends SecuredResource {
  getPath(): string {
    return '/documents/catpics';
  }

  getAuthenticators(): Authenticator[] {
    return [new BasicAuthenticator(), new JWTAuthenticator()];
  }

  bind(app: Express): void {
    app.get(this.getPath(), interactive(this.getAuthenticators(), randomPicture));

    app.post(this.getPath(), protectedRoute(...this.getAuthenticators()), assertAdmin, upload);
  }
}

export async function randomPicture() {
  const catPic = await catPicsRepository()
    .createQueryBuilder('catPics')
    .orderBy('RANDOM()')
    .getOne();

  if (!catPic) {
    return reply({ error: 'No cat pics found' }, 404);
  }

  return reply(catPic.dataUrl);
}
