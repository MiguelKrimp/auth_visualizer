import { REST_HOST } from '../../api/host';
import { throwResponseError } from '../../api/util';
import { AbstractFlowExecutor } from './AbstractFlowExecutor';

function signIn(signal: AbortSignal) {
  const url = new URL('/oidc/start', REST_HOST);
  const popup = window.open(url.href, '_blank', 'popup,width=520,height=720');
  if (!popup) throw new Error('Allow pop-ups to sign in with the provider.');
  return new Promise<string>((resolve, reject) => {
    const finish = (receipt?: string) => {
      clearInterval(check);
      clearTimeout(deadline);
      window.removeEventListener('message', onMessage);
      signal.removeEventListener('abort', cancel);
      popup.close();
      if (receipt) resolve(receipt);
      else reject(new Error('Provider sign-in cancelled, expired or unavailable.'));
    };
    const cancel = () => finish();
    const onMessage = (e: MessageEvent) => {
      if (e.origin === url.origin && e.source === popup && e.data?.type === 'oidc-complete') {
        finish(typeof e.data.receipt === 'string' ? e.data.receipt : undefined);
      }
    };
    const check = setInterval(() => {
      if (popup.closed) cancel();
    }, 500);
    const deadline = setTimeout(cancel, 300000);
    signal.addEventListener('abort', cancel, { once: true });
    window.addEventListener('message', onMessage);
  });
}
export class OidcExecutor extends AbstractFlowExecutor {
  protected async execute() {
    this.emit({ from: 'Client', to: 'Server', label: 'Start OpenID Connect' });
    const login = signIn(this.signal);
    this.response('Redirect to identity provider');
    this.emit({ from: 'Client', to: 'Identity provider', label: 'Sign in with provider' });
    const receipt = await login;
    this.emit({ from: 'Identity provider', to: 'Client', label: 'Return to callback' });
    this.emit({ from: 'Client', to: 'Server', label: 'Complete sign-in' });
    const token = await this.call(
      '/oidc/complete',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt }),
      },
      false,
    );
    this.response('Issue local session');
    this.emit({ from: 'Client', to: 'Server', label: 'Request protected resource' });
    const response = await fetch(REST_HOST + '/documents/catpics', {
      headers: { Authorization: 'Bearer ' + token },
      signal: this.signal,
    });
    if (!response.ok) await throwResponseError(response);
    this.emit({
      from: 'Server',
      to: 'Client',
      label: 'Image received',
      image: await response.text(),
    });
  }
}
