import type { StepIDs } from '@auth-visualizer/common/authflow/steps/StepIDs';

export const StepLabels: Record<StepIDs, string> = {
  OidcCallback: 'Check callback state',
  OidcExchange: 'Exchange code with PKCE',
  OidcVerified: 'Verify signed ID token',
  OidcSession: 'Link provider identity',
  PasswordAccepted: 'Verify password',
  TotpChallenge: 'Create one-time challenge',
  TotpVerified: 'Check time-based code',
  TwoFactorsRequired: 'Check both factors',
  // basic auth
  DecodeBasicHeader: 'Decode Authorization header',
  LookupUserPassword: 'Look up user in database',
  VerifyPassword: 'Verify password with bcrypt',
  // JWT auth
  ExtractToken: 'Extract JWT from Authorization Header',
  DecodeToken: 'Decode JWT',
  VerifyToken: 'Verify JWT',
  LookupUser: 'Look up user from JWT payload',
  // jwt issue
  BuildClaims: 'Build claims for JWT',
  CreateToken: 'Create JWT from claims',
  // passkey register
  CreateRegistrationOptions: 'Create registration options',
  VerifiedRegisterToken: 'Verify registration token containing original challenge',
  VerifyRegisterChallenge: 'Verify registration challenge response',
  SaveAuthenticator: 'Save authenticator in database',
  // passkey login
  CreateAuthenticationOptions: 'Create authentication options',
  VerifiedChallengeToken: 'Verify challenge token containing original challenge',
  LookupAuthenticator: 'Look up authenticator in database',
  VerifyLoginChallenge: 'Verify login challenge response',
  UpdateAuthenticatorCounter: 'Update authenticator counter in database',
} as const;
