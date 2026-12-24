export type OidcSteps = {
  OidcCallback: { data: { stateChecked: true } };
  OidcExchange: { data: { grant: 'authorization_code'; pkce: 'S256' } };
  OidcVerified: { data: { issuer: string; signatureChecked: true; nonceChecked: true } };
  OidcSession: { data: { linked: true } };
};
