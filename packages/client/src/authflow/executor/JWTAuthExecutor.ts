import { AbstractFlowExecutor } from './AbstractFlowExecutor';

export class JWTAuthExecutor extends AbstractFlowExecutor {
  private jwt?: string;

  protected async execute() {
    if (!this.jwt) {
      this.jwt = await this.call('/login/jwt', {
        method: 'POST',
        headers: { Authorization: this.basicHeader },
      });
      this.response('Received JWT', { jwt: this.jwt });
      this.emit({ from: 'Client', to: 'Client', label: 'Use JWT for authentication' });
      await this.pause();
    }
    await this.getDocument('Bearer ' + this.jwt);
  }
}
