import { randomUUID } from 'node:crypto';

import * as oidc from 'openid-client';

import DataSource from '../database/DataSource';
import { ExternalIdentity } from '../database/entities/ExternalIdentity';
import { User } from '../database/entities/User';
import { EnvironmentVars } from '../Environment';
import { ExpiringStore } from './ExpiringStore';

const {
  OIDC_CLIENT_ID: clientId,
  OIDC_CLIENT_SECRET: secret,
  OIDC_ISSUER: issuer,
  OIDC_REDIRECT_URI: redirect,
} = process.env;
export const oidcEnabled = !!(clientId && secret && issuer && redirect);
export const callback = oidcEnabled ? new URL(redirect!) : undefined;
const loopback = (url: URL) =>
  EnvironmentVars.development &&
  url.protocol === 'http:' &&
  ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
if (
  callback &&
  (callback.pathname !== '/oidc/callback' ||
    callback.search ||
    callback.hash ||
    (!loopback(callback) && callback.protocol !== 'https:'))
)
  throw new Error('Invalid OIDC callback URL');

async function discover() {
  const server = new URL(issuer!);
  const execute = [oidc.enableNonRepudiationChecks];
  if (loopback(server)) execute.push(oidc.allowInsecureRequests);
  return oidc.discovery(server, clientId!, secret!, oidc.ClientSecretBasic(secret), {
    execute,
    timeout: 10,
  });
}
let configuration: Promise<oidc.Configuration> | undefined;
type Login = {
  state: string;
  nonce: string;
  verifier: string;
  binding: string;
  config: oidc.Configuration;
};
const pending = new ExpiringStore<Login>(300_000);
const callbacks = new ExpiringStore<{ login: Login; url: URL }>(60_000);

export async function beginOidc() {
  configuration ??= discover().catch((e) => {
    configuration = undefined;
    throw e;
  });
  const config = await configuration;
  const state = oidc.randomState(),
    nonce = oidc.randomNonce(),
    verifier = oidc.randomPKCECodeVerifier();
  const binding = randomUUID();
  const url = oidc.buildAuthorizationUrl(config, {
    response_type: 'code',
    scope: 'openid',
    redirect_uri: callback!.href,
    state,
    nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
  });
  pending.set(state, { state, nonce, verifier, binding, config });
  return { binding, url };
}
export function receiveCallback(originalUrl: string, binding?: string) {
  const url = new URL(callback!.href);
  url.search = new URL(originalUrl, callback!).search;
  const states = url.searchParams.getAll('state');
  if (states.length !== 1 || !binding) return;
  const login = pending.get(states[0]!);
  if (!login || login.binding !== binding) return;
  pending.take(login.state);
  if (url.searchParams.has('error') || url.searchParams.getAll('code').length !== 1) return;
  const receipt = randomUUID();
  callbacks.set(receipt, { login, url });
  return receipt;
}
export async function exchange(receipt: string) {
  const entry = callbacks.take(receipt);
  if (!entry) throw new Error('Callback expired');
  const { login, url } = entry;
  const tokens = await oidc.authorizationCodeGrant(login.config, url, {
    pkceCodeVerifier: login.verifier,
    expectedNonce: login.nonce,
    expectedState: login.state,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims?.sub || claims.iss !== issuer) throw new Error('Invalid identity');
  return { issuer: claims.iss, subject: claims.sub, expires: claims.exp };
}

// Never attach a provider identity to a local user based on a matching email or name.
export async function localIdentity(issuer: string, subject: string) {
  return DataSource.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [
      issuer,
      subject,
    ]);
    const existing = await manager.findOneBy(ExternalIdentity, { issuer, subject });
    if (existing) return manager.findOneByOrFail(User, { username: existing.username });
    const username = 'oidc-' + randomUUID();
    const user = await manager.save(User, { username, passwordHash: '!' });
    await manager.insert(ExternalIdentity, { issuer, subject, username });
    return user;
  });
}
