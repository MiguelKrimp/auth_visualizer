import { useEffect, useRef, useState } from 'react';
import { LuImage, LuPlay, LuRefreshCw, LuRotateCcw, LuStepForward } from 'react-icons/lu';

import type { SpySession } from '../api/spySession/SpySession';
import type { AuthFlow, Credentials, Step } from '../authflow/AuthFlow';
import type { AbstractFlowExecutor } from '../authflow/executor/AbstractFlowExecutor';
import { CodeDialog, type CodeRequest } from './CodeDialog';
import { Diagram } from './Diagram';
import { Dialog, Login } from './Dialog';
import { Inspector } from './Inspector';

type Props = {
  flow: AuthFlow;
  enabled: boolean;
  session?: SpySession | null;
  manual: boolean;
  setManual: (value: boolean) => void;
};

export function Workspace({ flow, session, manual, setManual, enabled }: Props) {
  const [code, setCode] = useState<CodeRequest>();
  const [login, setLogin] = useState(false);
  const [image, setImage] = useState<string>();
  const [trace, setTrace] = useState<Step[]>([]);
  const [selected, select] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [running, setRunning] = useState(false);
  const [runSession, setRunSession] = useState<SpySession>();
  const [paused, setPaused] = useState(false);
  const current = useRef<AbstractFlowExecutor | null>(null);
  const live = trace.length > 0;
  const steps = live ? trace : flow.preview;
  const last = trace.at(-1);
  const previewOnly = !enabled || !session;
  const index = selected ?? (live ? trace.length - 1 : -1);

  useEffect(
    () => () => {
      current.current?.abort();
      current.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!session) {
      setLogin(false);
      setCode(undefined);
    }
    if (running && session !== runSession) {
      current.current?.abort();
      current.current = null;
      setRunning(false);
      setPaused(false);
      select(null);
      setTrace((prev) => [
        ...prev,
        { from: 'Client', to: 'Client', label: 'Connection lost', error: true },
      ]);
    }
  }, [session, runSession, running]);

  function reset() {
    current.current?.abort();
    current.current = null;
    setRunSession(undefined);
    setTrace([]);
    select(null);
    setRunning(false);
    setPaused(false);
    setPlaying(false);
    setImage(undefined);
    setCode(undefined);
  }
  async function execute(executor: AbstractFlowExecutor) {
    current.current = executor;
    setRunning(true);
    await executor.start();
    if (current.current === executor) {
      setRunning(false);
      setPaused(false);
    }
  }
  function start(credentials?: Credentials) {
    if (!session || !flow.executor) return;
    setLogin(false);
    reset();
    setRunSession(session);
    void execute(
      new flow.executor({
        session,
        thirdParty: flow.thirdParty,
        credentials,
        manual,
        onPause: setPaused,
        askCode: (prompt, signal) =>
          new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
            setCode({
              prompt,
              submit: (value) => {
                signal.removeEventListener('abort', abort);
                setCode(undefined);
                resolve(value);
              },
            });
          }),
        emit: (step) => {
          select(null);
          setTrace((prev) => [...prev, step]);
        },
      }),
    );
  }

  useEffect(() => {
    if (!playing || manual) return;
    const timer = setTimeout(() => {
      if (index === steps.length - 1) setPlaying(false);
      else select(index + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [playing, manual, index, steps.length]);

  function statusLabel() {
    if (playing) return 'Walkthrough';
    if (!live) return 'Preview';
    if (last?.error) return 'Failed';
    if (paused) return 'Paused';
    return running ? 'Running' : 'Completed';
  }
  const status = statusLabel();
  return (
    <>
      <div className="workspace-title row">
        <h2>Authentication flow</h2>
        <div className="controls">
          {!live && !playing && (
            <button
              className="switch"
              role="switch"
              aria-checked={manual}
              onClick={() => setManual(!manual)}
              title="Pause at each step"
            >
              <span />
              Step mode
            </button>
          )}
          {(live || playing) && (
            <button className="secondary" onClick={reset} title="Reset flow">
              <LuRotateCcw />
              Reset
            </button>
          )}
          {last?.image && !running && (
            <button className="secondary" onClick={() => setImage(last.image)}>
              <LuImage />
              View image
            </button>
          )}
          {last?.image && !running && flow.id === 'jwt' && session && session === runSession && (
            <button
              className="secondary"
              onClick={() => {
                if (current.current) void execute(current.current);
              }}
            >
              <LuRefreshCw />
              Reuse JWT
            </button>
          )}
          {running ? (
            <button className="primary" disabled={!paused} onClick={() => current.current?.next()}>
              <LuStepForward />
              {paused ? 'Next step' : 'Running…'}
            </button>
          ) : playing ? (
            <button
              className="primary"
              onClick={() => {
                if (index === steps.length - 1) setPlaying(false);
                else select(index + 1);
              }}
            >
              <LuStepForward />
              {index === steps.length - 1 ? 'Finish' : 'Next step'}
            </button>
          ) : (
            <button
              className="primary"
              onClick={() => {
                if (previewOnly) {
                  reset();
                  select(0);
                  setPlaying(true);
                } else if (flow.id === 'oidc') start();
                else setLogin(true);
              }}
            >
              <LuPlay fill="currentColor" />
              {previewOnly ? 'Play preview' : live ? 'Run again' : 'Start flow'}
            </button>
          )}
        </div>
      </div>
      <div className="workspace">
        <Diagram {...{ flow, steps, index, select, status, setImage }} />
        <Inspector {...{ flow, steps, index, select, live, setImage }} />
      </div>
      {code && <CodeDialog request={code} cancel={reset} />}
      {login && (
        <Login passkey={flow.id === 'webauthn'} onClose={() => setLogin(false)} onStart={start} />
      )}
      {image && (
        <Dialog title="Protected image" onClose={() => setImage(undefined)}>
          <img className="result" alt="Cat from the protected resource" src={image} />
        </Dialog>
      )}
    </>
  );
}
