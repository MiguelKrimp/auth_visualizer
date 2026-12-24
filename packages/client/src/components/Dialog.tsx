import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { LuFingerprint, LuX } from 'react-icons/lu';

import { UserEndpoint } from '../api/rest/UserEndpoint';
import type { Credentials } from '../authflow/AuthFlow';

export function Dialog({
  title,
  wide,
  children,
  onClose,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={wide ? 'wide' : undefined}
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <LuX />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

type LoginProps = {
  passkey: boolean;
  onClose: () => void;
  onStart: (credentials?: Credentials) => void;
};
export function Login({ passkey, onClose, onStart }: LoginProps) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const title = passkey
    ? signup
      ? 'Register passkey'
      : 'Passkey login'
    : signup
      ? 'Create demo account'
      : 'Demo login';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const username = String(form.get('username'));
    const password = String(form.get('password'));
    if (signup && !passkey) {
      if (form.get('confirm') !== password) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      try {
        await new UserEndpoint().post(username, password);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not create account');
        return;
      } finally {
        setBusy(false);
      }
    }
    if (active.current) onStart({ username, password });
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <p>
        {passkey && signup
          ? 'Use an existing demo account to register your passkey.'
          : 'Use demo credentials only. This tool can display passwords and tokens in the trace.'}
      </p>
      {passkey && !signup ? (
        <button className="primary" onClick={() => onStart()}>
          <LuFingerprint />
          Log in with passkey
        </button>
      ) : (
        <form onSubmit={submit}>
          <label>
            Username
            <input name="username" required autoComplete="off" />
          </label>
          <label>
            Password
            <input type="password" name="password" required autoComplete="off" />
          </label>
          {signup && !passkey && (
            <label>
              Confirm password
              <input type="password" name="confirm" required autoComplete="off" />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {signup ? title : 'Log in'}
          </button>
        </form>
      )}
      <button
        className="link"
        disabled={busy}
        onClick={() => {
          setSignup(!signup);
          setError('');
        }}
      >
        {signup ? 'Back to login' : passkey ? 'Register a passkey' : 'Create demo account'}
      </button>
    </Dialog>
  );
}
