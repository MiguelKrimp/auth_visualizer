import type { TotpPrompt } from '@auth-visualizer/common';
import type { IconType } from 'react-icons';

import type { SpySession } from '../api/spySession/SpySession';
import type { AbstractFlowExecutor } from './executor/AbstractFlowExecutor';

export type Party = 'Client' | 'Server' | 'Database' | 'Authenticator' | 'Identity provider';

export type Step = {
  from: Party;
  to: Party;
  label: string;
  detail?: string;
  data?: unknown;
  image?: string;
  error?: boolean;
};

export type Credentials = { username: string; password: string };
export type RunOptions = {
  session: SpySession;
  thirdParty: Party;
  manual: boolean;
  askCode: (prompt: TotpPrompt, signal: AbortSignal) => Promise<string>;
  credentials?: Credentials;
  emit: (step: Step) => void;
  onPause: (paused: boolean) => void;
};

export type AuthFlow = {
  id: string;
  label: string;
  icon: IconType;
  description: string;
  infoLink: string;
  capability?: 'totp' | 'oidc';
  note: string;
  thirdParty: Party;
  preview: Step[];
  executor?: new (options: RunOptions) => AbstractFlowExecutor;
};
