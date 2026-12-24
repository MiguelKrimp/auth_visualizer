import {
  type AdminSession,
  MAX_IMAGE_BYTES,
  type Page,
  type PictureSummary,
  type UserSummary,
} from '@auth-visualizer/common';

import { encodeBasicCredentials } from '../../util/EncodingUtil';
import { REST_HOST } from '../host';

async function send(
  path: string,
  authorization: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const response = await fetch(REST_HOST + '/admin/' + path, {
    method,
    signal,
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 401)
      throw new Error(
        path === 'session' ? 'Invalid credentials.' : 'Session expired. Sign in again.',
      );
    if (response.status === 403) throw new Error('You need administrator access.');
    const message = await response.text();
    throw new Error(
      response.status < 500 && message.length < 150 ? message : 'Could not complete the request.',
    );
  }
  return response;
}
async function request<T>(...args: Parameters<typeof send>): Promise<T> {
  return (await send(...args)).json();
}

export type Section = 'users' | 'pictures';
export type Entry = UserSummary | PictureSummary;
export function loginAdmin(username: string, password: string) {
  return request<AdminSession>(
    'session',
    'Basic ' + encodeBasicCredentials(username, password),
    'POST',
  );
}
export function adminApi(session: AdminSession) {
  const auth = 'Bearer ' + session.token;
  return {
    list: (section: Section, page: number, query: string, signal: AbortSignal) =>
      request<Page<Entry>>(
        section + '?page=' + page + '&q=' + encodeURIComponent(query),
        auth,
        'GET',
        undefined,
        signal,
      ),
    image: (id: number) => request<{ dataUrl: string }>('pictures/' + id, auth),
    change: (path: string, method: string, body?: unknown) => send(path, auth, method, body),
  };
}
export function readPhoto(file: File) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error('Choose an image up to 2 MiB.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Cannot read this file.'));
    reader.readAsDataURL(file);
  });
}
