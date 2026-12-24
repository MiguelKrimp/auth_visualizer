import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { LuCircleHelp, LuLockKeyhole } from 'react-icons/lu';

import { connectSession, type SpySession } from './api/spySession/SpySession';
import { flows } from './authflow/Flows';
import { Dialog } from './components/Dialog';
import { Workspace } from './components/Workspace';

export default function App() {
  const [flow, setFlow] = useState(flows[0]!);
  const [session, setSession] = useState<SpySession | null>();
  const [manual, setManual] = useState(true);
  const [help, setHelp] = useState(false);
  useEffect(() => connectSession(setSession), []);
  useEffect(() => session?.configure(manual), [session, manual]);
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
              title={item.executor ? item.label : 'Preview only'}
            >
              <item.icon />
              {item.label}
              {!item.executor && <LuLockKeyhole className="lock" aria-label="Preview only" />}
            </button>
          ))}
        </nav>
        <Workspace
          key={flow.id}
          flow={flow}
          session={session}
          manual={manual}
          setManual={setManual}
        />
      </main>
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
