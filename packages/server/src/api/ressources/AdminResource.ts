import { roles } from '@auth-visualizer/common';
import { type Express, type Request, type Response, Router } from 'express';
import { ILike } from 'typeorm';

import DataSource from '../../database/DataSource';
import { catPicsRepository } from '../../database/entities/CatPics';
import { Role } from '../../database/entities/Role';
import { User, userRepository } from '../../database/entities/User';
import { decodeImage, pictureName } from '../../services/ImageService';
import { JWTAge, JWTAudience, JWTService } from '../../services/JWTService';
import { LoggingService } from '../../services/LoggingService';
import { PasswordService } from '../../services/PasswordService';
import { AdminAuthenticator } from '../middleware/authentication/AdminAuthenticator';
import { protectedRoute } from '../middleware/authentication/AuthenticationMiddleware';
import { BasicAuthenticator } from '../middleware/authentication/BasicAuthenticator';
import { assertAdmin } from '../middleware/authorization/assertAdmin';

const logger = LoggingService.withName('Administration');
const pageSize = 10;
function filters(req: Request) {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const page = Number(req.query.page);
  const skip = Number.isInteger(page) && page > 0 && page < 100000 ? page * pageSize : 0;
  return {
    filter: ILike('%' + query.replace(/[\\%_]/g, '\\$&') + '%'),
    pagination: { skip, take: pageSize },
  };
}
function imageId(req: Request) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : 0;
}

export async function upload(req: Request, res: Response) {
  const name = pictureName(req.body?.name ?? req.body?.label ?? 'Untitled');
  if (!name) return res.status(400).send('Provide a name up to 100 characters.');
  const image = await decodeImage(req.body?.dataUrl);
  if (!image)
    return res.status(400).send('Use a valid PNG, JPEG or WebP up to 2 MiB and 16 megapixels.');
  const { id, mimeType } = await catPicsRepository().save({ name, ...image });
  logger.info({ actor: req.principal?.username, id }, 'Added picture');
  return res.status(201).json({ id, name, mimeType });
}

async function changeUser(req: Request, res: Response) {
  const username = String(req.params.username);
  const actor = req.principal!;
  const remove = req.method === 'DELETE';
  const role = req.body?.role;
  if (!remove && !roles.includes(role)) return res.status(400).send('Invalid role');
  if (username === actor.username)
    return res.status(409).send('You cannot remove your account or change your own role.');
  // Serialize changes to the admin set, including simultaneous demotions.
  const status = await DataSource.transaction(async (manager) => {
    const users = manager.getRepository(User);
    const admins = await users
      .createQueryBuilder('account')
      .select(['account.username'])
      .where('account.role = :role', { role: Role.Admin })
      .orderBy('account.username', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
    if (!admins.some((a) => a.username === actor.username)) return 403;
    const target = await users.findOne({
      where: { username },
      lock: { mode: 'pessimistic_write' },
    });
    if (!target) return 404;
    if (target.role === Role.Admin && admins.length <= 1) return 409;
    if (remove) await users.delete({ username });
    else await users.update({ username }, { role });
    return 204;
  });
  if (status === 204)
    logger.info(
      { actor: actor.username, username, role: remove ? undefined : role },
      remove ? 'Deleted user' : 'Changed role',
    );
  return res.sendStatus(status);
}

export function registerAdmin(app: Express) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/session', protectedRoute(new BasicAuthenticator()), assertAdmin, (req, res) => {
    const { username, createdAt } = req.principal!;
    const token = JWTService.createToken(
      { aud: JWTAudience.Admin, sub: username, created: createdAt.getTime() },
      JWTAge.Short,
    );
    res.json({ token, username });
  });
  router.use(protectedRoute(new AdminAuthenticator(), new BasicAuthenticator()), assertAdmin);
  router.get('/users', async (req, res) => {
    const { filter, pagination } = filters(req);
    const [items, total] = await userRepository().findAndCount({
      select: { username: true, createdAt: true, role: true },
      where: { username: filter },
      order: { username: 'ASC' },
      ...pagination,
    });
    res.json({ items, total, pageSize });
  });
  router.post('/users', async (req, res) => {
    const { username, password, role } = req.body ?? {};
    if (
      typeof username !== 'string' ||
      !username.trim() ||
      username.length > 100 ||
      username.includes(':') ||
      typeof password !== 'string' ||
      !password ||
      Buffer.byteLength(password) > 72 ||
      !roles.includes(role)
    ) {
      return res.status(400).send('Check the username, password (up to 72 bytes) and role.');
    }
    const created = await userRepository()
      .createQueryBuilder()
      .insert()
      .values({ username, role, passwordHash: PasswordService.hashPassword(password) })
      .orIgnore()
      .returning('username')
      .execute();
    if (!created.raw.length) return res.status(409).send('Username already exists.');
    logger.info({ actor: req.principal!.username, username, role }, 'Created user');
    return res.sendStatus(201);
  });
  router.patch('/users/:username', changeUser);
  router.delete('/users/:username', changeUser);
  router.get('/pictures', async (req, res) => {
    const { filter, pagination } = filters(req);
    const [items, total] = await catPicsRepository().findAndCount({
      select: { id: true, name: true, mimeType: true },
      where: { name: filter },
      order: { id: 'DESC' },
      ...pagination,
    });
    res.json({ items, total, pageSize });
  });
  router.get('/pictures/:id', async (req, res) => {
    const picture = await catPicsRepository().findOneBy({ id: imageId(req) });
    if (!picture) return res.sendStatus(404);
    return res.json(picture);
  });
  router.post('/pictures', upload);
  router.patch('/pictures/:id', async (req, res) => {
    const id = imageId(req);
    const name = pictureName(req.body?.name);
    if (!name) return res.status(400).send('Provide a name up to 100 characters.');
    const result = await catPicsRepository().update({ id }, { name });
    if (!result.affected) return res.sendStatus(404);
    logger.info({ actor: req.principal!.username, id }, 'Renamed picture');
    return res.sendStatus(204);
  });
  router.delete('/pictures/:id', async (req, res) => {
    const id = imageId(req);
    const result = await catPicsRepository().delete({ id });
    if (!result.affected) return res.sendStatus(404);
    logger.info({ actor: req.principal!.username, id }, 'Deleted picture');
    return res.sendStatus(204);
  });
  app.use('/admin', router);
}
