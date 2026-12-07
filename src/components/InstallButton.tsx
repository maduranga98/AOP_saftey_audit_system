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
