import type { TotpPrompt } from '@auth-visualizer/common';

import { AbstractFlowExecutor } from './AbstractFlowExecutor';

export class TotpExecutor extends AbstractFlowExecutor {
  protected async execute() {
    this.emit({ from: 'Client', to: 'Server', label: 'Submit demo credentials' });
    const prompt = await this.call<TotpPrompt>(
      '/login/totp/start',
      { method: 'POST', headers: { Authorization: this.basicHeader } },
      false,
    );
    this.response(prompt.qr ? 'Set up authenticator' : 'Request second factor');
    this.signal.throwIfAborted();
    const code = await this.options.askCode(prompt, this.signal);
    this.emit({ from: 'Authenticator', to: 'Client', label: 'Enter one-time code' });
    this.emit({ from: 'Client', to: 'Server', label: 'Submit code' });
    const proof = await this.call(
      '/login/totp/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge: prompt.challenge, code }),
      },
      false,
    );
    this.response('Issue two-factor token');
    this.emit({ from: 'Client', to: 'Server', label: 'Request protected resource' });
    await this.getDocument('Bearer ' + proof, '/documents/totp', false);
  }
}
