import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { disablePush, enablePush, pushState, type PushState } from '@/lib/push';
import { timeAgo } from '@/lib/dates';
import { BellIcon } from './icons';
import { InstallButton } from './InstallButton';
import { Alert, Button, Modal, cx } from './ui';

/** Bell with an unread badge. The panel lists notifications and turns phone notifications on or off. */
export function NotificationsBell() {
  const { uid } = useAuth();
  const navigate = useNavigate();
  const { items, unread, markRead } = useNotifications(uid);
  const { canInstall, iosHint } = useInstallPrompt();
  const [open, setOpen] = useState(false);
  const [push, setPush] = useState<PushState>(pushState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePush = async () => {
    setBusy(true);
    setError(null);
    try {
      if (push === 'on') {
        await disablePush();
        setPush('off');
      } else {
        setPush(await enablePush());
      }
    } catch {
      setError('Could not change notifications. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const openItem = (id: string, link: string, read: boolean) => {
    if (!read) void markRead([id]);
    setOpen(false);
    if (link) navigate(link);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-red-100 hover:bg-brand-600 hover:text-white"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        title="Notifications"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-900">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      <Modal
        open={open}
        title="Notifications"
        onClose={() => setOpen(false)}
        footer={
          <>
            {unread > 0 && (
              <Button variant="secondary" onClick={() => void markRead(items.filter((n) => !n.read).map((n) => n.id))}>
                Mark all read
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Close</Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Alert>{error}</Alert>}

          {push === 'off' && (
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm">
              <span className="flex-1 text-slate-600">Get alerts on this phone, even when the app is closed.</span>
              <Button size="sm" loading={busy} onClick={togglePush}>Turn on</Button>
            </div>
          )}
          {push === 'on' && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex-1">Phone notifications are on for this device.</span>
              <button onClick={togglePush} disabled={busy} className="font-medium text-slate-700 hover:underline">Turn off</button>
            </div>
          )}
          {push === 'blocked' && <Alert tone="info">Notifications are blocked for this site. Allow them in the browser's site settings, then reopen this panel.</Alert>}
          {(canInstall || iosHint) && <InstallButton className="w-full" />}

          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="-mx-5 divide-y divide-slate-100">
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n.id, n.link, n.read)} className="flex w-full gap-3 px-5 py-3 text-left hover:bg-slate-50">
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-600')} />
                    <span className="min-w-0 flex-1">
                      <span className={cx('block text-sm', n.read ? 'text-slate-700' : 'font-semibold text-slate-900')}>{n.title}</span>
                      <span className="block text-sm text-slate-500">{n.body}</span>
                      {n.createdAt && <span className="block text-xs text-slate-400">{timeAgo(n.createdAt.toMillis())}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </>
  );
}
