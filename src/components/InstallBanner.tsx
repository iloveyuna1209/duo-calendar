import { Share, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'duocalendar_install_banner_dismissed';

export function InstallBanner() {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    setIsIos(/iPad|iPhone|iPod/i.test(ua) || (ua.includes('Mac') && 'ontouchend' in document));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (isStandalone || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      dismiss();
    }
    setDeferredPrompt(null);
  };

  return (
    <aside className="install-banner" aria-label="安裝到主畫面提示">
      <div className="install-banner-icon">
        {isIos ? <Share size={18} /> : <Smartphone size={18} />}
      </div>
      <div className="install-banner-body">
        <strong>免開發者模式！加到手機主畫面像 App 一樣開</strong>
        {isIos ? (
          <span>
            點 Safari 底部「分享」按鈕 → 選擇「加入主畫面」，就能全螢幕秒開雙人年曆。
          </span>
        ) : deferredPrompt ? (
          <div style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-accent"
              style={{ padding: '6px 12px', fontSize: 12.5 }}
              onClick={handleInstallClick}
            >
              立即安裝到主畫面
            </button>
          </div>
        ) : (
          <span>在瀏覽器選單點選「安裝應用程式」或「加入主畫面」，離線也能看今日年曆。</span>
        )}
      </div>
      <button
        type="button"
        className="install-banner-close"
        aria-label="關閉安裝提示"
        onClick={dismiss}
      >
        <X size={16} />
      </button>
    </aside>
  );
}
