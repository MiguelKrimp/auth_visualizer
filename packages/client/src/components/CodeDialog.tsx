import type { TotpPrompt } from '@auth-visualizer/common';

import { Dialog } from './Dialog';

export type CodeRequest = { prompt: TotpPrompt; submit: (code: string) => void };
export function CodeDialog({ request, cancel }: { request: CodeRequest; cancel: () => void }) {
  const { prompt, submit } = request;
  return (
    <Dialog title={prompt.qr ? 'Set up two factors' : 'Verify your login'} onClose={cancel}>
      {prompt.qr && (
        <>
          <p>Scan once with your authenticator app. This protects the TOTP exercise only.</p>
          <img className="qr" src={prompt.qr} alt="Authenticator setup QR code" />
          <details>
            <summary>Enter setup key manually</summary>
            <code>{prompt.setupKey}</code>
          </details>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(String(new FormData(e.currentTarget).get('code')));
        }}
      >
        <label>
          Six-digit code
          <input
            name="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
            autoComplete="one-time-code"
            maxLength={6}
          />
        </label>
        <button className="primary">Verify code</button>
      </form>
      <p>Use a fresh code from your authenticator. The challenge expires in three minutes.</p>
    </Dialog>
  );
}
