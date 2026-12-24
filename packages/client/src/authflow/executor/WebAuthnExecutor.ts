import {
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from '@simplewebauthn/browser';

import { WebAuthnLoginEndpoint } from '../../api/rest/WebAuthnLoginEndpoint';
import { WebAuthnRegisterEndpoint } from '../../api/rest/WebAuthnRegisterEndpoint';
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
    const endpoint = new WebAuthnRegisterEndpoint();
    const message = endpoint.getGetMessageData(this.basicHeader, this.sessionId);
    this.request('GET ' + endpoint.getPath(), message);
    const { options, token } = await endpoint.get(message.headers, this.signal);
    this.response('Registration options', { options, token });
    const credential = await this.interact('navigator.credentials.create', options, () =>
      startRegistration({ optionsJSON: options }),
    );
    const post = endpoint.getPostMessageData(this.basicHeader, token, credential, this.sessionId);
    this.request('POST ' + endpoint.getPath(), post);
    return endpoint.post(post.headers, post.body, this.signal);
  }

  private async login() {
    const endpoint = new WebAuthnLoginEndpoint();
    this.request('GET ' + endpoint.getPath());
    const { options, token } = await endpoint.get(this.sessionId, this.signal);
    this.response('Authentication options', { options, token });
    const credential = await this.interact('navigator.credentials.get', options, () =>
      startAuthentication({ optionsJSON: options }),
    );
    const post = endpoint.getPostMessageData(token, credential, this.sessionId);
    this.request('POST ' + endpoint.getPath(), post);
    return endpoint.post(post.headers, post.body, this.signal);
  }
}
