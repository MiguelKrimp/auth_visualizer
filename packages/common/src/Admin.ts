export const roles = ['admin', 'user', 'temp_user'] as const;
export type AdminRole = (typeof roles)[number];
export type UserSummary = { username: string; role: AdminRole; createdAt: string };
export type PictureSummary = { id: number; name: string; mimeType: string };
export type AdminSession = { token: string; username: string };
export type Page<T> = { items: T[]; total: number; pageSize: number };
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
