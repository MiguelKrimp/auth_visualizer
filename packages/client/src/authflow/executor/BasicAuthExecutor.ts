import { AbstractFlowExecutor } from './AbstractFlowExecutor';

export class BasicAuthExecutor extends AbstractFlowExecutor {
  protected execute() {
    return this.getDocument(this.basicHeader);
  }
}
