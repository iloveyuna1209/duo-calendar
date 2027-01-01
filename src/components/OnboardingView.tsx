import {
  ArrowLeft,
  ArrowRight,
  CalendarHeart,
  Camera,
  Check,
  Loader2,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { processIllustrationCutoutBlob } from '../core/renderer/floodFillCutout';
import type { UserProfile } from '../core/models';

interface OnboardingViewProps {
  profile: UserProfile;
  existingSheetUrl: string | null;
  onComplete: (params: {
    displayName: string;
    birthday: string | null;
    characterDesc: string;
    characterBlob: Blob | null;
    characterPreviewUrl: string | null;
  }) => Promise<void>;
}

export function OnboardingView({
  profile,
  existingSheetUrl,
  onComplete,
}: OnboardingViewProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(
    profile.display_name === '新夥伴' ? '' : profile.display_name,
  );
  const [birthday, setBirthday] = useState(profile.birthday ?? '');

  const [charDesc, setCharDesc] = useState(profile.character_prompt_desc ?? '');
  const [charPreviewUrl, setCharPreviewUrl] = useState<string | null>(existingSheetUrl);
  const [charBlob, setCharBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (charPreviewUrl && charPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(charPreviewUrl);
      }
    };
  }, [charPreviewUrl]);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg('請先輸入你的暱稱喔');
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const processed = await processIllustrationCutoutBlob(file, {
        whiteThreshold: 248,
        cropPadding: 8,
        maxWidth: 768,
        maxHeight: 768,
      });
      setCharBlob(processed);
      setCharPreviewUrl(URL.createObjectURL(processed));
    } catch {
      setCharBlob(file);
      setCharPreviewUrl(URL.createObjectURL(file));
    } finally {
      e.target.value = '';
    }
  };

  const handleFinish = async (skipCharacter = false) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onComplete({
        displayName: displayName.trim() || '新夥伴',
        birthday: birthday || null,
        characterDesc: skipCharacter ? '' : charDesc.trim(),
        characterBlob: skipCharacter ? null : charBlob,
        characterPreviewUrl: skipCharacter ? null : charPreviewUrl,
      });
    } catch (err) {
      setErrorMsg(`初始設定儲存失敗：${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <section className="section-card onboarding-card">
        <div className="onboarding-steps" aria-label="初始設定步驟">
          <span className={`step-pill ${step === 1 ? 'active' : 'done'}`}>
            {step > 1 ? <Check size={12} /> : '1'} 個人資料
          </span>
          <span className="step-divider" />
          <span className={`step-pill ${step === 2 ? 'active' : ''}`}>
            2 專屬手繪角色
          </span>
        </div>

        {step === 1 ? (
          <form onSubmit={handleNextStep} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ textAlign: 'center', padding: '6px 0 4px' }}>
              <div className="onboarding-icon-badge">
                <CalendarHeart size={24} />
              </div>
              <h1 className="login-title" style={{ fontSize: 22, marginTop: 10 }}>
                歡迎來到雙人互動年曆
              </h1>
              <p className="section-hint" style={{ marginTop: 4 }}>
                先建立你的個人檔案，之後隨時都能在「設定」修改。
              </p>
            </div>

            <div className="field">
              <label htmlFor="onboard-name" className="field-label">
                你的暱稱（必填）
              </label>
              <input
                id="onboard-name"
                type="text"
                className="input"
                maxLength={20}
                placeholder="例如：小熊、Momo、阿明"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="field">
              <label htmlFor="onboard-bday" className="field-label">
                你的生日（當日年曆將自動換上生日主題）
              </label>
              <input
                id="onboard-bday"
                type="date"
                className="input"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
              />
            </div>

            {errorMsg && <div className="error-box">{errorMsg}</div>}

            <button type="submit" className="btn btn-primary" style={{ marginTop: 4 }}>
              下一步：設定專屬手繪角色
              <ArrowRight size={16} />
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ textAlign: 'center', padding: '4px 0' }}>
              <div className="onboarding-icon-badge">
                <UserRound size={24} />
              </div>
              <h1 className="login-title" style={{ fontSize: 21, marginTop: 10 }}>
                設定你的專屬手繪角色
              </h1>
              <p className="section-hint" style={{ marginTop: 4 }}>
                上傳一張代表你（或毛孩、玩偶）的照片，系統每天會自動用這個角色繪製隔天的透明去背插畫。
              </p>
            </div>

            {charPreviewUrl ? (
              <div className="studio-preview checkerboard" style={{ height: 180 }}>
                <img src={charPreviewUrl} alt="角色參考預覽" />
              </div>
            ) : (
              <button
                type="button"
                className="upload-dropzone"
                onClick={() => fileRef.current?.click()}
              >
                <Camera size={24} />
                <span>點這裡上傳角色參考照片</span>
              </button>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handlePhotoChange}
            />

            {charPreviewUrl && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fileRef.current?.click()}
              >
                <Camera size={16} />
                更換參考照片
              </button>
            )}

            <div className="field">
              <label htmlFor="onboard-char-desc" className="field-label">
                角色特徵備註（選填，可指定保留或排除配飾）
              </label>
              <input
                id="onboard-char-desc"
                type="text"
                className="input"
                maxLength={120}
                placeholder="例：保留藍色小睡帽；或「只要角色本體，拿掉原圖眼鏡與包包」"
                value={charDesc}
                onChange={(e) => setCharDesc(e.target.value)}
              />
            </div>

            {errorMsg && <div className="error-box">{errorMsg}</div>}

            <div className="btn-row" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={16} />
                上一步
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => handleFinish(false)}
              >
                {busy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                {charBlob ? '生成並開始使用' : '完成初始設定'}
              </button>
            </div>

            {!charBlob && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => handleFinish(true)}
                style={{ fontSize: 12.5 }}
              >
                先略過角色上傳，之後到「設定」補建
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
