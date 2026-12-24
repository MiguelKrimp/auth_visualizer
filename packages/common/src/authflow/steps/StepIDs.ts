import type { BasicAuthSteps } from './authenticators/BasicAuthSteps';
import type { JWTAuthSteps } from './authenticators/JwtAuthSteps';
import type { JwtIssueSteps } from './resources/JwtIssueSteps';
import type { OidcSteps } from './resources/OidcSteps';
import type { PasskeyLoginSteps } from './resources/PasskeyLoginSteps';
import type { PasskeyRegisterSteps } from './resources/PasskeyRegisterSteps';
import type { TotpSteps } from './resources/TotpSteps';

export type StepIDs =
  | keyof OidcSteps
  | keyof TotpSteps
  | keyof BasicAuthSteps
  | keyof JWTAuthSteps
  | keyof JwtIssueSteps
  | keyof PasskeyLoginSteps
  | keyof PasskeyRegisterSteps;
