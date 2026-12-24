export type TotpSteps = {
  PasswordAccepted: { data: { verified: true } };
  TotpChallenge: { data: { enrollment: boolean; period: number } };
  TotpVerified: { data: { verified: boolean } };
  TwoFactorsRequired: { data: { factors: string[] } };
};
export type TotpPrompt = { challenge: string; qr?: string; setupKey?: string };
