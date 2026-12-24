import { ResponseError } from '../../api/util';
import { encodeBasicCredentials } from '../../util/EncodingUtil';
import { StepLabels } from '../../util/StepLabels';
import type { RunOptions, Step } from '../AuthFlow';

export abstract class AbstractFlowExecutor {
  private readonly controller = new AbortController();
  private resume?: (proceed: boolean) => void;
  protected readonly signal = this.controller.signal;
  protected get basicHeader() {
    const credentials = this.options.credentials;
    if (!credentials) throw new Error('Missing credentials');
    return 'Basic ' + encodeBasicCredentials(credentials.username, credentials.password);
  }

  constructor(protected readonly options: RunOptions) {}

  protected abstract execute(): Promise<void>;

  async start() {
    try {
      await this.execute();
    } catch (error) {
      if (!this.signal.aborted) {
        this.emit({
          from: error instanceof ResponseError ? 'Server' : 'Client',
          to: 'Client',
          label: error instanceof Error ? error.message : 'Request failed',
          detail: error instanceof ResponseError ? error.detailMsg : undefined,
          error: true,
        });
      }
    }
  }

  protected emit(step: Step) {
    this.signal.throwIfAborted();
    this.options.emit(step);
  }

  protected async pause() {
    if (!this.options.manual) return;
    await new Promise<void>((resolve, reject) => {
      this.resume = (proceed) => (proceed ? resolve() : reject(this.signal.reason));
      this.options.onPause(true);
    });
    this.signal.throwIfAborted();
  }

  next() {
    const resume = this.resume;
    this.resume = undefined;
    this.options.onPause(false);
    resume?.(true);
  }

  abort() {
    this.controller.abort();
    this.resume?.(false);
  }

  protected call<T = string>(path: string, init: RequestInit = {}, trace = true) {
    const { session, manual, thirdParty } = this.options;
    if (trace)
      this.emit({
        from: 'Client',
        to: 'Server',
        label: (init.method ?? 'GET') + ' ' + path,
        data: init,
      });
    return session.request<T>(path, init, this.signal, manual, ({ name, data }, resume) => {
      const database =
        thirdParty === 'Database' && ['LookupUserPassword', 'LookupUser'].includes(name);
      this.emit({
        from: name === 'OidcVerified' ? 'Identity provider' : 'Server',
        to: name === 'OidcExchange' ? 'Identity provider' : database ? 'Database' : 'Server',
        label: StepLabels[name],
        data,
      });
      if (manual) {
        this.resume = (proceed) => {
          if (proceed) resume();
        };
        this.options.onPause(true);
      }
    });
  }

  protected response(label: string, data?: unknown) {
    this.emit({ from: 'Server', to: 'Client', label, data });
  }

  protected async getDocument(header: string, path = '/documents/catpics', trace = true) {
    const image = await this.call(path, { headers: { Authorization: header } }, trace);
    this.emit({ from: 'Server', to: 'Client', label: 'Image received', image });
  }
}
