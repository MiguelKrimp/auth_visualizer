import './admin.css';

import { type AdminSession, type Page, roles } from '@auth-visualizer/common';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  LuChevronLeft,
  LuChevronRight,
  LuImage,
  LuImages,
  LuLogOut,
  LuPencil,
  LuPlus,
  LuSearch,
  LuTrash2,
  LuUsers,
} from 'react-icons/lu';

import {
  adminApi,
  type Entry,
  loginAdmin,
  readPhoto,
  type Section,
} from '../../api/rest/AdminEndpoint';
import { Dialog } from '../Dialog';

type Action =
  | { type: 'add' }
  | { type: 'edit' | 'delete'; entry: Entry }
  | { type: 'view'; name: string; image: string };
const message = (error: unknown) => (error instanceof Error ? error.message : 'Request failed');
const label = (entry: Entry) => ('username' in entry ? entry.username : entry.name);
const roleNames = { admin: 'Administrator', user: 'User', temp_user: 'Temporary user' };

export function AdminPanel({ close }: { close: () => void }) {
  const [session, setSession] = useState<AdminSession>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>('users');
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      setSession(await loginAdmin(String(data.get('username')), String(data.get('password'))));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog wide={!!session} title={session ? 'Administration' : 'Admin login'} onClose={close}>
      {session ? (
        <div className="manager">
          <div className="row admin-head">
            <nav aria-label="Administration">
              <button aria-pressed={section === 'users'} onClick={() => setSection('users')}>
                <LuUsers />
                Users
              </button>
              <button aria-pressed={section === 'pictures'} onClick={() => setSection('pictures')}>
                <LuImages />
                Pictures
              </button>
            </nav>
            <button className="link" onClick={() => setSession(undefined)} title={session.username}>
              <LuLogOut />
              Sign out
            </button>
          </div>
          <Listing key={section} session={session} section={section} />
        </div>
      ) : (
        <form onSubmit={signIn}>
          <p>Manage users and pictures. Admin requests stay out of the flow diagram.</p>
          <label>
            Username
            <input name="username" required autoComplete="username" />
          </label>
          <label>
            Password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">
            Sign in
          </button>
        </form>
      )}
    </Dialog>
  );
}

function Listing({ section, session }: { section: Section; session: AdminSession }) {
  const api = useMemo(() => adminApi(session), [session]);
  const [page, setPage] = useState(0);
  const [query, search] = useState('');
  const [data, setData] = useState<Page<Entry>>();
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const users = section === 'users';
  const noun = users ? 'user' : 'picture';
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    const timer = setTimeout(() => {
      api
        .list(section, page, query, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          if (!result.items.length && page > 0) setPage(page - 1);
          else setData(result);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(message(e));
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [section, api, page, query, revision]);
  function show(next?: Action) {
    setError('');
    setAction(next);
  }
  async function preview(id: number, name: string) {
    setBusy(true);
    try {
      show({ type: 'view', name, image: (await api.image(id)).dataUrl });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || action.type === 'view') return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (action.type === 'add') {
        const body = users
          ? Object.fromEntries(form)
          : { name: form.get('name'), dataUrl: await readPhoto(form.get('file') as File) };
        await api.change(section, 'POST', body);
        setPage(0);
        search('');
      } else {
        const item = action.entry;
        const id = 'username' in item ? encodeURIComponent(item.username) : item.id;
        await api.change(
          section + '/' + id,
          action.type === 'delete' ? 'DELETE' : 'PATCH',
          action.type === 'edit' ? Object.fromEntries(form) : undefined,
        );
      }
      show();
      refresh((i) => i + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const editing = action?.type === 'edit' ? action.entry : undefined;
  if (action?.type === 'view')
    return (
      <>
        <h3>{action.name}</h3>
        <img className="result" alt={action.name} src={action.image} />
        <button className="secondary" onClick={() => show()}>
          Back to pictures
        </button>
      </>
    );
  if (action)
    return (
      <form onSubmit={save}>
        <h3>
          {action.type === 'add'
            ? 'Add ' + noun
            : (action.type === 'delete' ? 'Delete ' : 'Edit ') + label(action.entry)}
        </h3>
        {action.type === 'delete' ? (
          <p>
            This permanently deletes the {noun}
            {users ? ' and its linked sign-in methods' : ''}.
          </p>
        ) : users ? (
          <>
            {!editing && (
              <>
                <label>
                  Username
                  <input name="username" required maxLength={100} pattern="[^:]+" />
                </label>
                <label>
                  Password
                  <input name="password" type="password" autoComplete="new-password" required />
                </label>
              </>
            )}
            <label>
              Role
              <select
                name="role"
                defaultValue={editing && 'role' in editing ? editing.role : 'user'}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {roleNames[role]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label>
              Picture name
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={editing && 'name' in editing ? editing.name : ''}
              />
            </label>
            {!editing && (
              <label>
                PNG, JPEG or WebP up to 2 MiB
                <input name="file" type="file" accept="image/png,image/jpeg,image/webp" required />
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="controls">
          <button type="button" className="secondary" disabled={busy} onClick={() => show()}>
            Cancel
          </button>
          <button
            className={action.type === 'delete' ? 'danger primary' : 'primary'}
            disabled={busy}
          >
            {action.type === 'delete' ? 'Delete' : 'Save'}
          </button>
        </div>
      </form>
    );
  return (
    <>
      <div className="controls manage-tools">
        <label>
          <LuSearch />
          <input
            aria-label={'Search ' + section}
            type="search"
            placeholder={'Search ' + section}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <button className="primary" onClick={() => show({ type: 'add' })}>
          <LuPlus />
          Add {noun}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading…</p>}
      {data && (
        <>
          <div className="entries">
            {!data.total && <p>No {section} found.</p>}
            {data.items.map((entry) => {
              const user = 'username' in entry;
              const own = user && entry.username === session.username;
              const name = label(entry);
              return (
                <div key={user ? entry.username : entry.id} className="row entry">
                  <div>
                    <strong>
                      {name}
                      {own ? ' (you)' : ''}
                    </strong>
                    <p>
                      {user
                        ? roleNames[entry.role] +
                          ' · ' +
                          new Date(entry.createdAt).toLocaleDateString()
                        : entry.mimeType}
                    </p>
                  </div>
                  <div className="tools">
                    {!user && (
                      <button
                        className="icon"
                        aria-label={'View ' + name}
                        onClick={() => void preview(entry.id, name)}
                        disabled={busy}
                      >
                        <LuImage />
                      </button>
                    )}
                    <button
                      className="icon"
                      aria-label={'Edit ' + name}
                      disabled={own || busy}
                      onClick={() => show({ type: 'edit', entry })}
                    >
                      <LuPencil />
                    </button>
                    <button
                      className="icon delete"
                      aria-label={'Delete ' + name}
                      disabled={own || busy}
                      onClick={() => show({ type: 'delete', entry })}
                    >
                      <LuTrash2 />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="row">
            <p>
              {data.total} {section}
            </p>
            <div className="tools">
              <button
                className="icon"
                disabled={!page}
                aria-label="Previous page"
                onClick={() => setPage(page - 1)}
              >
                <LuChevronLeft />
              </button>
              {page + 1} / {pages}
              <button
                className="icon"
                disabled={page + 1 >= pages}
                aria-label="Next page"
                onClick={() => setPage(page + 1)}
              >
                <LuChevronRight />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
