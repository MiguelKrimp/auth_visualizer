import { JWTEndpoint } from '../../api/rest/JWTEndpoint';
import { AbstractFlowExecutor } from './AbstractFlowExecutor';

export class JWTAuthExecutor extends AbstractFlowExecutor {
  private jwt?: string;

  protected async execute() {
    if (!this.jwt) {
      const endpoint = new JWTEndpoint();
      const message = endpoint.getPostMessageData(this.basicHeader, this.sessionId);
      this.request('POST ' + endpoint.getPath(), message);
      this.jwt = await endpoint.post(message.headers, this.signal);
      this.response('Received JWT', { jwt: this.jwt });
      this.emit({ from: 'Client', to: 'Client', label: 'Use JWT for authentication' });
      await this.pause();
    }
    await this.getDocument('Bearer ' + this.jwt);
  }
}
