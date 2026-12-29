import { Loader2, LogIn, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import { InstallBanner } from './InstallBanner';

interface LoginViewProps {
  onContinueDemo: () => void;
}

export function LoginView({ onContinueDemo }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setError(
        '目前尚未設定 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY，可先點下方「單機預覽模式」體驗全部功能，或在 Vercel / Cloudflare Pages 填入環境變數。',
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { error: authErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (authErr) throw authErr;
    } catch (e) {
      setError(`Google 登入啟動失敗，請確認 Supabase Redirect URLs 已加入目前網址：${String(e)}`);
      setLoading(false);
    }
  };

  return (
    <main className="login-shell">
      <InstallBanner />

      <section className="login-hero">
        <img
          src="/images/default-vignette.png"
          alt="雙人互動年曆手繪小熊與白兔插畫"
          className="login-mascot"
        />
        <h1 className="login-title">雙人互動年曆</h1>
        <p className="login-hand">每天一張手繪小日常，與你在乎的人同步。</p>

        <div className="login-features">
          <div className="login-feat-item">
            <strong>手寫年曆卡</strong>
            農曆、節日換膚與自動對比
          </div>
          <div className="login-feat-item">
            <strong>AI 劇情工作室</strong>
            專屬角色生圖＋外圍去背
          </div>
          <div className="login-feat-item">
            <strong>手繪便利貼</strong>
            即時打氣與戳一下互動
          </div>
          <div className="login-feat-item">
            <strong>純 PWA 免設定</strong>
            Safari 加入主畫面立即用
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          id="btn-google-login"
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={handleGoogleLogin}
        >
          {loading ? <Loader2 size={18} className="spin" /> : <LogIn size={18} />}
          使用 Google 帳號登入並雙人連動
        </button>

        {error && <div className="error-box">{error}</div>}

        <button
          id="btn-offline-demo"
          type="button"
          className="btn btn-secondary"
          onClick={onContinueDemo}
        >
          <Sparkles size={16} />
          先以單機預覽模式體驗全部功能
        </button>
      </div>
    </main>
  );
}
