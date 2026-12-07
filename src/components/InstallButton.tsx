import { useState } from 'react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { DownloadIcon } from './icons';
import { Button, Modal } from './ui';

/** "Install app" button. Renders nothing when the app is already installed or the browser can't install it. */
export function InstallButton({ className }: { className?: string }) {
  const { canInstall, iosHint, install } = useInstallPrompt();
  const [help, setHelp] = useState(false);
  if (!canInstall && !iosHint) return null;

  return (
    <>
      <Button variant="secondary" className={className} onClick={() => (canInstall ? void install() : setHelp(true))}>
        <DownloadIcon width={16} height={16} /> Install app
      </Button>
      <Modal open={help} title="Install on iPhone or iPad" onClose={() => setHelp(false)} footer={<Button onClick={() => setHelp(false)}>Got it</Button>}>
        <p className="text-sm text-slate-600">
          In Safari, tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>. The app opens full screen and works offline.
        </p>
      </Modal>
    </>
  );
}

/** Compact install button for the header. Only shown while the browser offers installation. */
export function InstallIconButton() {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;
  return (
    <button
      onClick={() => void install()}
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-red-50 ring-1 ring-inset ring-white/30 hover:bg-brand-600 sm:ring-0"
      aria-label="Install app"
      title="Install app on this device"
    >
      <DownloadIcon width={18} height={18} />
      <span className="hidden sm:inline">Install</span>
    </button>
  );
}
