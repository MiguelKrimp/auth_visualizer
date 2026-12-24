import { Express } from 'express';

import { catPicsRepository } from '../../../../database/entities/CatPics';
import { LoggingService } from '../../../../services/LoggingService';
import { protectedRoute } from '../../../middleware/authentication/AuthenticationMiddleware';
import { Authenticator } from '../../../middleware/authentication/Authenticator';
import { BasicAuthenticator } from '../../../middleware/authentication/BasicAuthenticator';
import { JWTAuthenticator } from '../../../middleware/authentication/JWTAuthenticator';
import { assertAdmin } from '../../../middleware/authorization/assertAdmin';
import { interactive, reply } from '../../InteractiveResource';
import { SecuredResource } from '../../SecuredResource';

const Logger = LoggingService.withName('CatPicResource');
export class CatPicResource extends SecuredResource {
  getPath(): string {
    return '/documents/catpics';
  }

  getAuthenticators(): Authenticator[] {
    return [new BasicAuthenticator(), new JWTAuthenticator()];
  }

  bind(app: Express): void {
    app.get(
      this.getPath(),
      interactive(this.getAuthenticators(), async () => {
        const catPic = await catPicsRepository()
          .createQueryBuilder('catPics')
          .orderBy('RANDOM()')
          .getOne();

        if (!catPic) {
          // AI is responsible for the quality of this error message, not me.
          return reply({ error: 'No cat pics found' }, 404);
        }

        return reply(catPic.dataUrl);
      }),
    );

    app.post(
      this.getPath(),
      protectedRoute(...this.getAuthenticators()),
      assertAdmin,
      async (req, res) => {
        const { dataUrl, label } = req.body;

        if (!dataUrl) {
          return res.status(400).json({ error: 'Missing dataUrl' });
        }

        const catPic = catPicsRepository().create({ dataUrl, name: label || 'Unnamed cutie' });
        await catPicsRepository().save(catPic);

        Logger.info(`New cat pic added: ${catPic.name}`);

        res.status(201).json(catPic);
      },
    );
  }
}
