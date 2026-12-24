import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import {
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from '@simplewebauthn/browser';

import { AbstractFlowExecutor } from './AbstractFlowExecutor';

export class WebAuthnExecutor extends AbstractFlowExecutor {
  override abort() {
    WebAuthnAbortService.cancelCeremony();
    super.abort();
  }

  protected async execute() {
    const token = this.options.credentials ? await this.register() : await this.login();
    this.response('Received JWT', { jwt: token });
    await this.getDocument('Bearer ' + token);
  }

  private async interact<T>(method: string, options: unknown, prompt: () => Promise<T>) {
    this.emit({ from: 'Client', to: 'Client', label: 'Call the WebAuthn API' });
    await this.pause();
    this.emit({ from: 'Client', to: 'Authenticator', label: method, data: options });
    const credential = await prompt();
    this.emit({
      from: 'Authenticator',
      to: 'Client',
      label: 'Receive credential',
      data: credential,
    });
    await this.pause();
    return credential;
  }

  private async register() {
    const path = '/login/webauthn/register';
    const headers = { Authorization: this.basicHeader, 'Content-Type': 'application/json' };
    const { options, token } = await this.call<{
      options: PublicKeyCredentialCreationOptionsJSON;
      token: string;
    }>(path, { headers });
    this.response('Registration options', { options, token });
    const response = await this.interact('navigator.credentials.create', options, () =>
      startRegistration({ optionsJSON: options }),
    );
    return this.call(path, { method: 'POST', headers, body: JSON.stringify({ token, response }) });
  }

  private async login() {
    const path = '/login/webauthn';
    const { options, token } = await this.call<{
      options: PublicKeyCredentialRequestOptionsJSON;
      token: string;
    }>(path);
    this.response('Authentication options', { options, token });
    const response = await this.interact('navigator.credentials.get', options, () =>
      startAuthentication({ optionsJSON: options }),
    );
    return this.call(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, response }),
    });
  }
}
