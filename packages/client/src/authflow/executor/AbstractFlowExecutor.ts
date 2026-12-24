import { DocumentEndpoint } from '../../api/rest/DocumentEndpoint';
import { ResponseError } from '../../api/util';
import { encodeBasicCredentials } from '../../util/EncodingUtil';
import { StepLabels } from '../../util/StepLabels';
import type { RunOptions, Step } from '../AuthFlow';

export abstract class AbstractFlowExecutor {
  private readonly controller = new AbortController();
  private resume?: (proceed: boolean) => void;
  private unsubscribe?: () => void;
  protected readonly signal = this.controller.signal;
  protected get sessionId() {
    return this.options.session.sessionId;
  }
  protected get basicHeader() {
    const credentials = this.options.credentials;
    if (!credentials) throw new Error('Missing credentials');
    return 'Basic ' + encodeBasicCredentials(credentials.username, credentials.password);
  }

  constructor(protected readonly options: RunOptions) {}

  protected abstract execute(): Promise<void>;

  async start() {
    const { session, manual } = this.options;

    this.unsubscribe = session.onPause(({ name, data }) => {
      const database =
        this.options.thirdParty === 'Database' &&
        ['LookupUserPassword', 'LookupUser'].includes(name);
      this.emit({
        from: 'Server',
        to: database ? 'Database' : 'Server',
        label: StepLabels[name],
        data,
      });
      if (manual) {
        this.resume = (proceed) => {
          if (proceed) session.resume(name);
        };
        this.options.onPause(true);
      }
    });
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
    } finally {
      this.unsubscribe();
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
    this.unsubscribe?.();
    this.controller.abort();
    this.resume?.(false);
    this.options.session.abort();
  }

  protected request(label: string, data?: unknown) {
    this.emit({ from: 'Client', to: 'Server', label, data });
  }

  protected response(label: string, data: unknown) {
    this.emit({ from: 'Server', to: 'Client', label, data });
  }

  protected async getDocument(header: string) {
    const endpoint = new DocumentEndpoint();
    const message = endpoint.getGetMessageData(header, this.sessionId);
    this.request('GET ' + endpoint.getPath(), message);
    const image = await endpoint.get(message.headers, this.signal);
    this.emit({ from: 'Server', to: 'Client', label: 'Image received', image });
  }
}
