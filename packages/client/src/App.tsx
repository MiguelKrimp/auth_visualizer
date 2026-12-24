import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { LuSettings } from 'react-icons/lu';
import { LuCircleHelp, LuLockKeyhole } from 'react-icons/lu';

import { REST_HOST } from './api/host';
import { connectSession, type SpySession } from './api/spySession/SpySession';
import type { AuthFlow } from './authflow/AuthFlow';
import { flows } from './authflow/Flows';
import { AdminPanel } from './components/admin/AdminPanel';
import { Dialog } from './components/Dialog';
import { Workspace } from './components/Workspace';

export default function App() {
  const [flow, setFlow] = useState(flows[0]!);
  const [session, setSession] = useState<SpySession | null>();
  const [manual, setManual] = useState(true);
  const [help, setHelp] = useState(false);
  const [admin, setAdmin] = useState(false);
  useEffect(() => connectSession(setSession), []);
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    fetch(REST_HOST + '/features', { signal: controller.signal })
      .then((response) => response.json())
      .then(setFeatures)
      .catch(() => {
        if (!controller.signal.aborted) setFeatures({});
      });
    return () => controller.abort();
  }, [session]);
  function enabled(item: AuthFlow) {
    return !!item.executor && (!item.capability || !!features[item.capability]);
  }
  return (
    <>
      <header>
        <div className="wrap row">
          <h1>
            <img src="/favicon.svg" alt="" width="34" />
            Auth <span>Visualizer</span>
          </h1>
          <div className="tools">
            <span
              className={'connection ' + (session ? 'online' : '')}
              title={
                session
                  ? 'Spy session connected'
                  : 'Live flows require the Socket.IO server. You can still explore all previews.'
              }
            >
              <i className="dot" />
              {session ? 'Connected' : session === null ? 'Preview only' : 'Connecting'}
            </span>
            <button
              className="icon"
              aria-label="Administration"
              title="Administration"
              onClick={() => setAdmin(true)}
            >
              <LuSettings />
            </button>
            <button
              className="icon"
              aria-label="How to use"
              title="How to use"
              onClick={() => setHelp(true)}
            >
              <LuCircleHelp />
            </button>
            <a
              className="icon"
              aria-label="GitHub repository"
              title="GitHub repository"
              target="_blank"
              rel="noreferrer"
              href="https://github.com/MiguelKrimp/auth_visualizer"
            >
              <FaGithub />
            </a>
          </div>
        </div>
      </header>
      <main className="wrap">
        <nav aria-label="Authentication method">
          {flows.map((item) => (
            <button
              key={item.id}
              aria-pressed={item === flow}
              onClick={() => setFlow(item)}
              title={enabled(item) ? item.label : 'Preview only'}
            >
              <item.icon />
              {item.label}
              {!enabled(item) && <LuLockKeyhole className="lock" aria-label="Preview only" />}
            </button>
          ))}
        </nav>
        <Workspace
          key={flow.id}
          enabled={enabled(flow)}
          flow={flow}
          session={session}
          manual={manual}
          setManual={setManual}
        />
      </main>
      {admin && <AdminPanel close={() => setAdmin(false)} />}
      {help && (
        <Dialog title="How to use Auth Visualizer" onClose={() => setHelp(false)}>
          <p>
            Choose an authentication method. Read the diagram from top to bottom and select an arrow
            or a step to inspect it.
          </p>
          <p>
            Start a live flow with a demo account when connected. In step mode, choose Next step to
            continue at each pause. Reset clears the trace. Data may contain sensitive values, so
            never use real passwords.
          </p>
          <p>
            With no server, or for methods marked with a lock, Play preview walks through an example
            without sending any requests.
          </p>
        </Dialog>
      )}
    </>
  );
}
