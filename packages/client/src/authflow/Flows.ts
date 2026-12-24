import { LuFingerprint, LuKeyRound, LuNetwork, LuScanLine, LuShieldCheck } from 'react-icons/lu';

import type { AuthFlow, Party, Step } from './AuthFlow';
import { BasicAuthExecutor } from './executor/BasicAuthExecutor';
import { JWTAuthExecutor } from './executor/JWTAuthExecutor';
import { OidcExecutor } from './executor/OidcExecutor';
import { TotpExecutor } from './executor/TotpExecutor';
import { WebAuthnExecutor } from './executor/WebAuthnExecutor';

function step(from: Party, to: Party, label: string, detail: string): Step {
  return { from, to, label, detail };
}

const lookup = step(
  'Server',
  'Database',
  'Look up user',
  'The server looks up the account by username. The database stores a password hash.',
);
const hash = step(
  'Database',
  'Server',
  'Return password hash',
  'The database returns the stored bcrypt hash to the server. It stays on the server side.',
);
const verify = step(
  'Server',
  'Server',
  'Verify password',
  'The server uses bcrypt to compare the submitted password with the stored hash. A mismatch ends the request with HTTP 401.',
);
const resource = step(
  'Server',
  'Client',
  'Return protected resource',
  'After successful authentication the server returns a random cat picture from the database.',
);
const token = step(
  'Client',
  'Server',
  'Request protected resource',
  'The client sends the JWT as a bearer token in the Authorization header. The server verifies the token before granting access.',
);

export const flows: AuthFlow[] = [
  {
    id: 'basic-auth',
    label: 'Basic Auth',
    icon: LuKeyRound,
    thirdParty: 'Database',
    description:
      'The client sends a username and password with each request, encoded in Base64 in the Authorization header.',
    infoLink: 'https://www.rfc-editor.org/rfc/rfc7617',
    note: 'Base64 is reversible. Always use HTTPS to protect credentials in transit.',
    preview: [
      step(
        'Client',
        'Server',
        'Send credentials',
        'The browser requests GET /documents/catpics with an Authorization: Basic header. The server decodes the username and password.',
      ),
      lookup,
      hash,
      verify,
      resource,
    ],
    executor: BasicAuthExecutor,
  },
  {
    id: 'jwt',
    label: 'JWT',
    icon: LuScanLine,
    thirdParty: 'Database',
    description:
      'The server issues a signed JSON Web Token after login. The client can reuse it to request protected resources.',
    infoLink: 'https://www.rfc-editor.org/rfc/rfc7519',
    note: 'A signature protects integrity. Anyone with the token can still read its claims.',
    preview: [
      step(
        'Client',
        'Server',
        'Request token',
        'POST /login/jwt sends Basic credentials to the token endpoint.',
      ),
      lookup,
      hash,
      verify,
      step(
        'Server',
        'Client',
        'Issue signed JWT',
        'The server signs a token with a subject, audience and expiration time.',
      ),
      token,
      resource,
    ],
    executor: JWTAuthExecutor,
  },
  {
    id: 'webauthn',
    label: 'WebAuthn',
    icon: LuFingerprint,
    thirdParty: 'Authenticator',
    description:
      'A passkey lets the client prove its identity by signing a fresh challenge with a registered authenticator.',
    infoLink: 'https://www.w3.org/TR/webauthn-3/',
    note: 'The private key stays with the authenticator. The server checks the signature using a public key.',
    preview: [
      step(
        'Client',
        'Server',
        'Request challenge',
        'The client starts a passkey login at GET /login/webauthn.',
      ),
      step(
        'Server',
        'Client',
        'Return challenge',
        'The server generates a fresh challenge and sends the authentication options.',
      ),
      step(
        'Client',
        'Authenticator',
        'Ask for a signature',
        'The browser calls navigator.credentials.get with the server options.',
      ),
      step(
        'Authenticator',
        'Client',
        'Sign challenge',
        'After user interaction, the authenticator returns a signed assertion.',
      ),
      step(
        'Client',
        'Server',
        'Submit assertion',
        'The server checks the challenge, origin, relying party and signature.',
      ),
      step(
        'Server',
        'Client',
        'Issue signed JWT',
        'The server issues a login token for subsequent requests.',
      ),
      token,
      resource,
    ],
    executor: WebAuthnExecutor,
  },
  {
    id: 'totp-2fa',
    executor: TotpExecutor,
    capability: 'totp',
    label: '2FA (TOTP)',
    icon: LuShieldCheck,
    thirdParty: 'Authenticator',
    description: 'A time-based one-time password adds a second factor to a password login.',
    infoLink: 'https://www.rfc-editor.org/rfc/rfc6238',
    note: 'A one-time code can still be phished. Never share a code with someone else.',
    preview: [
      step('Client', 'Server', 'Send credentials', 'The server checks the username and password.'),
      step(
        'Server',
        'Client',
        'Request second factor',
        'A short-lived challenge links the second factor to this login.',
      ),
      step(
        'Authenticator',
        'Client',
        'Enter one-time code',
        'The user copies the current code from their authenticator app.',
      ),
      step(
        'Client',
        'Server',
        'Submit code',
        'The server checks the time window and rejects reused codes.',
      ),
      resource,
    ],
  },
  {
    id: 'oidc',
    executor: OidcExecutor,
    capability: 'oidc',
    label: 'OIDC',
    icon: LuNetwork,
    thirdParty: 'Identity provider',
    description:
      'OpenID Connect lets a trusted identity provider authenticate the user for an application.',
    infoLink: 'https://openid.net/specs/openid-connect-core-1_0.html',
    note: 'Validate the issuer, audience, signature, expiration and nonce before trusting an ID token.',
    preview: [
      step(
        'Client',
        'Server',
        'Start sign-in',
        'The application creates a one-time state, nonce and PKCE challenge.',
      ),
      step(
        'Server',
        'Client',
        'Redirect browser',
        'The browser follows the provider’s authorization URL.',
      ),
      step(
        'Client',
        'Identity provider',
        'Sign in with provider',
        'The provider authenticates the user and asks for consent if needed.',
      ),
      step(
        'Identity provider',
        'Client',
        'Redirect with code',
        'The browser receives a redirect to the application callback.',
      ),
      step(
        'Client',
        'Server',
        'Deliver code',
        'The callback checks state and retrieves the PKCE verifier.',
      ),
      step(
        'Server',
        'Identity provider',
        'Exchange code',
        'The server calls the token endpoint with the code and verifier.',
      ),
      step(
        'Identity provider',
        'Server',
        'Return tokens',
        'The server validates the ID token and identifies the user.',
      ),
      step('Server', 'Client', 'Start session', 'The application establishes a local session.'),
    ],
  },
];
