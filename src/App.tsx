import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { autoInkForBackground } from './core/engines/contrastHelper';
import {
  formatLocalIsoDate,
  getStatusMeta,
  MOOD_OPTIONS,
  type MemoirCoverDesign,
  type MoodCode,
  type QuoteStyle,
  type ReactionCode,
  type ReactionTargetType,
  type UserStatusCode,
  type ViewMode,
} from './core/models';
import { CalendarHomeView } from './components/CalendarHomeView';
import { DoodleCheerView } from './components/DoodleCheerView';
import { LoginView } from './components/LoginView';
import { MemoirBookView } from './components/MemoirBookView';
import { OnboardingView } from './components/OnboardingView';
import { SettingsView } from './components/SettingsView';
import {
  createDailyWin,
  createDefaultDemoState,
  createDemoPartnerBundle,
  createRoomAnniversary,
  deleteDailyWin,
  deleteRoomAnniversary,
  fetchSupabaseWorkspace,
  invokePairRoom,
  invokeRecordAction,
  loadDemoState,
  saveDemoState,
  toggleItemReaction,
  updateProfileFields,
  uploadAndGenerateCharacterSheet,
  uploadDoodleAndSend,
  uploadMemoirCoverPhoto,
  upsertDailyEntry,
  type DuoWorkspaceState,
} from './services/duoService';
import { supabase } from './services/supabaseClient';

type PageKey = 'home' | 'memoir' | 'doodle' | 'settings';

function generateRandomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('無法讀取圖片資料'));
    reader.readAsDataURL(blob);
  });
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [demoMode, setDemoMode] = useState(false);

  const [workspace, setWorkspace] = useState<DuoWorkspaceState | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageKey>('home');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const loadedDateRef = useRef<string>(formatLocalIsoDate());

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Apply custom Application Background Color dynamically to CSS variables
  const appBgHex = workspace?.profile.app_bg_hex ?? '#F6F3EC';
  useEffect(() => {
    const root = document.documentElement;
    const ink = autoInkForBackground(appBgHex);
    root.style.setProperty('--paper-canvas', appBgHex);
    root.style.setProperty('--canvas-ink', ink.inkHex);
    root.style.setProperty('--canvas-muted', ink.mutedInkHex);
    if (ink.isDarkBg) {
      root.classList.add('canvas-dark');
    } else {
      root.classList.remove('canvas-dark');
    }
  }, [appBgHex]);

  // Auth listener
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) setDemoMode(false);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const refreshCloudWorkspace = useCallback(
    async (userId: string) => {
      loadedDateRef.current = formatLocalIsoDate();
      setLoadingWorkspace(true);
      setWorkspaceError(null);
      try {
        const data = await fetchSupabaseWorkspace(userId);
        setWorkspace(data);
      } catch (e) {
        const msg = `載入雲端資料失敗：${String(e)}`;
        setWorkspaceError(msg);
        showToast(msg);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [showToast],
  );

  // Load workspace when signed in or demo mode enabled
  useEffect(() => {
    if (session?.user?.id) {
      refreshCloudWorkspace(session.user.id);
    } else if (demoMode) {
      loadedDateRef.current = formatLocalIsoDate();
      setWorkspace(loadDemoState());
    } else {
      setWorkspace(null);
    }
  }, [session?.user?.id, demoMode, refreshCloudWorkspace]);

  // Auto-refresh when crossing local midnight (00:00) or resuming PWA on a new day
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId && !demoMode) return;

    const syncIfDateChanged = () => {
      const currentIso = formatLocalIsoDate();
      if (currentIso === loadedDateRef.current) return;
      loadedDateRef.current = currentIso;
      if (userId) {
        refreshCloudWorkspace(userId);
      } else if (demoMode) {
        setWorkspace(loadDemoState());
      }
    };

    let midnightTimer: number | null = null;
    const scheduleNextMidnight = () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        2,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        syncIfDateChanged();
        scheduleNextMidnight();
      }, delayMs);
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncIfDateChanged();
      }
    };

    scheduleNextMidnight();
    const fallbackInterval = window.setInterval(syncIfDateChanged, 60_000);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', syncIfDateChanged);
    window.addEventListener('pageshow', syncIfDateChanged);

    return () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      window.clearInterval(fallbackInterval);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', syncIfDateChanged);
      window.removeEventListener('pageshow', syncIfDateChanged);
    };
  }, [session?.user?.id, demoMode, refreshCloudWorkspace]);

  // Supabase Realtime sync for partner updates
  useEffect(() => {
    const client = supabase;
    if (!client || !session?.user?.id) return;
    const userId = session.user.id;
    const channel = client
      .channel(`duo-sync-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interactions' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_illustrations' },
        () => {
          refreshCloudWorkspace(userId);
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_tasks' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_entries' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members' }, () => {
        refreshCloudWorkspace(userId);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_anniversaries' },
        () => {
          refreshCloudWorkspace(userId);
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'item_reactions' }, () => {
        refreshCloudWorkspace(userId);
      })
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [session?.user?.id, refreshCloudWorkspace]);

  const mutateDemo = useCallback((updater: (prev: DuoWorkspaceState) => DuoWorkspaceState) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveDemoState(next);
      return next;
    });
  }, []);

  if (!authReady) {
    return (
      <div className="login-shell" style={{ alignItems: 'center' }}>
        <Loader2 size={28} className="spin" />
        <p className="section-hint">正在啟動雙人互動年曆…</p>
      </div>
    );
  }

  if (!session && !demoMode) {
    return <LoginView onContinueDemo={() => setDemoMode(true)} />;
  }

  if (!workspace) {
    if (workspaceError && !loadingWorkspace) {
      return (
        <div className="login-shell" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div className="error-box" style={{ width: '100%' }}>
            {workspaceError}
          </div>
          <div className="btn-row" style={{ width: '100%' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (session?.user?.id) refreshCloudWorkspace(session.user.id);
              }}
            >
              重新同步
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                if (supabase && session) await supabase.auth.signOut();
                setDemoMode(false);
                setWorkspace(null);
                setWorkspaceError(null);
              }}
            >
              登出帳號
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="login-shell" style={{ alignItems: 'center' }}>
        <Loader2 size={28} className="spin" />
        <p className="section-hint">正在同步你的手繪年曆…</p>
      </div>
    );
  }

  const isDemo = demoMode || !session;
  const todayIso = formatLocalIsoDate();

  // First-time onboarding setup
  if (!workspace.profile.onboarding_completed) {
    return (
      <OnboardingView
        profile={workspace.profile}
        existingSheetUrl={workspace.characterSheetSignedUrl}
        onComplete={async (params) => {
          if (isDemo) {
            const persistedSheetUrl = params.characterBlob
              ? await blobToDataUrl(params.characterBlob)
              : params.characterPreviewUrl && !params.characterPreviewUrl.startsWith('blob:')
                ? params.characterPreviewUrl
                : null;
            mutateDemo((prev) => ({
              ...prev,
              profile: {
                ...prev.profile,
                display_name: params.displayName,
                birthday: params.birthday,
                character_prompt_desc: params.characterDesc || prev.profile.character_prompt_desc,
                onboarding_completed: true,
              },
              characterSheetSignedUrl: persistedSheetUrl ?? prev.characterSheetSignedUrl,
            }));
            showToast('初始設定完成，歡迎開始使用雙人年曆！');
            return;
          }

          await updateProfileFields(workspace.profile.id, {
            display_name: params.displayName,
            birthday: params.birthday,
            character_prompt_desc: params.characterDesc || null,
            onboarding_completed: true,
          });

          if (params.characterBlob) {
            try {
              await uploadAndGenerateCharacterSheet({
                userId: workspace.profile.id,
                blob: params.characterBlob,
                description: params.characterDesc,
              });
            } catch (err) {
              showToast(`個人資料已儲存；角色生成暫時失敗，稍後可在「設定」重試：${String(err)}`);
            }
          }

          await refreshCloudWorkspace(workspace.profile.id);
          showToast('初始設定完成！');
        }}
      />
    );
  }

  const handleStatusChange = async (status: UserStatusCode, customLabel?: string) => {
    const meta = getStatusMeta(status);
    const label = customLabel ?? meta.defaultLabel;
    const expiresAt =
      status === 'free' ? null : new Date(Date.now() + 2 * 60 * 60_000).toISOString();

    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          current_status: status,
          status_label: label,
          status_expires_at: expiresAt,
        },
      }));
      showToast(`狀態已切換為：${label}`);
      return;
    }

    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            profile: {
              ...prev.profile,
              current_status: status,
              status_label: label,
              status_expires_at: expiresAt,
            },
          }
        : prev,
    );
    try {
      await invokeRecordAction({
        action: 'update_status',
        room_id: workspace.room?.id ?? null,
        entry_date: todayIso,
        status,
        status_label: label,
        expires_in_minutes: status === 'free' ? 0 : 120,
      });
      showToast(`已同步狀態：${label}`);
    } catch (e) {
      showToast(`狀態更新失敗：${String(e)}`);
    }
  };

  const handleBgColorChange = async (hex: string) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, custom_bg_hex: hex },
      }));
      return;
    }
    setWorkspace((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, custom_bg_hex: hex } } : prev,
    );
    try {
      await updateProfileFields(workspace.profile.id, { custom_bg_hex: hex });
    } catch (e) {
      showToast(`底色儲存失敗：${String(e)}`);
    }
  };

  const handleViewModeChange = async (mode: ViewMode) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, widget_view_mode: mode },
      }));
      return;
    }
    setWorkspace((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, widget_view_mode: mode } } : prev,
    );
    try {
      await updateProfileFields(workspace.profile.id, { widget_view_mode: mode });
    } catch (e) {
      showToast(`檢視模式儲存失敗：${String(e)}`);
    }
  };

  const handlePoke = async (): Promise<boolean> => {
    if (!workspace.partner) {
      showToast('至「設定」完成雙人連動後，就能互相戳一下囉！');
      return false;
    }

    if (workspace.latestPoke && workspace.latestPoke.sender_id === workspace.profile.id) {
      showToast(`需要等 ${workspace.partner.display_name} 回戳之後才能繼續戳喔！`);
      return false;
    }

    const newPoke = {
      id: `poke-${Date.now()}`,
      room_id: workspace.room?.id ?? 'solo',
      sender_id: workspace.profile.id,
      receiver_id: workspace.partner.id,
      entry_date: todayIso,
      kind: 'poke' as const,
      content: null,
      asset_url: null,
      created_at: new Date().toISOString(),
    };

    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        latestPoke: newPoke,
        interactions: [newPoke, ...prev.interactions],
      }));
      showToast(`已戳了 ${workspace.partner.display_name} 一下，等待對方回戳！`);
      return true;
    }

    if (!workspace.room) {
      showToast('配對房間後，戳一下就會即時通知對方喔！');
      return false;
    }

    setWorkspace((prev) =>
      prev
        ? { ...prev, latestPoke: newPoke, interactions: [newPoke, ...prev.interactions] }
        : prev,
    );
    try {
      await invokeRecordAction({
        action: 'poke',
        room_id: workspace.room.id,
        entry_date: todayIso,
      });
      return true;
    } catch (e) {
      showToast(`戳一下失敗：${String(e)}`);
      await refreshCloudWorkspace(workspace.profile.id);
      return false;
    }
  };

  const handleSimulatePartnerPokeBack = () => {
    if (!isDemo || !workspace.partner) return;
    const partnerPoke = {
      id: `poke-partner-${Date.now()}`,
      room_id: workspace.room?.id ?? 'demo-room',
      sender_id: workspace.partner.id,
      receiver_id: workspace.profile.id,
      entry_date: todayIso,
      kind: 'poke' as const,
      content: null,
      asset_url: null,
      created_at: new Date().toISOString(),
    };
    mutateDemo((prev) => ({
      ...prev,
      latestPoke: partnerPoke,
      interactions: [partnerPoke, ...prev.interactions],
    }));
    showToast(`${workspace.partner.display_name} 回戳了你一下！現在輪到你囉`);
  };

  const handleAddWin = async (title: string) => {
    if (isDemo) {
      const created = {
        id: `win-${Date.now()}`,
        user_id: workspace.profile.id,
        entry_date: todayIso,
        title,
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair' as const,
        sort_order: workspace.tasks.length,
      };
      mutateDemo((prev) => ({ ...prev, tasks: [...prev.tasks, created] }));
      showToast('已分享今日完成小事');
      return;
    }
    try {
      const created = await createDailyWin({
        userId: workspace.profile.id,
        entryDate: todayIso,
        title,
        sortOrder: workspace.tasks.length,
      });
      setWorkspace((prev) => (prev ? { ...prev, tasks: [...prev.tasks, created] } : prev));
      showToast('已分享今日完成小事');
      if (workspace.room) {
        invokeRecordAction({
          action: 'daily_win',
          room_id: workspace.room.id,
          entry_date: todayIso,
          content: title,
        }).catch(() => {});
      }
    } catch (e) {
      showToast(`新增分享失敗：${String(e)}`);
    }
  };

  const handleDeleteWin = async (taskId: string) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      return;
    }
    setWorkspace((prev) =>
      prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev,
    );
    try {
      await deleteDailyWin(taskId);
    } catch (e) {
      showToast(`刪除失敗：${String(e)}`);
    }
  };

  const handleSaveEntry = async (payload: { mood: MoodCode | null; reflection: string }) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        entry: {
          id: prev.entry?.id ?? `entry-${Date.now()}`,
          user_id: prev.profile.id,
          entry_date: todayIso,
          mood: payload.mood,
          reflection: payload.reflection.trim() || null,
          reflection_visibility: 'pair',
        },
      }));
      showToast('已儲存今日心情小記');
      return;
    }
    try {
      const saved = await upsertDailyEntry({
        userId: workspace.profile.id,
        entryDate: todayIso,
        mood: payload.mood,
        reflection: payload.reflection,
      });
      setWorkspace((prev) => (prev ? { ...prev, entry: saved } : prev));
      showToast('已儲存今日心情小記');
      if (workspace.room) {
        const moodLabel = MOOD_OPTIONS.find((m) => m.code === payload.mood)?.label;
        const textPreview = payload.reflection.trim().slice(0, 60);
        const summary = [moodLabel ? `心情：${moodLabel}` : null, textPreview || null]
          .filter(Boolean)
          .join('｜');
        invokeRecordAction({
          action: 'daily_entry',
          room_id: workspace.room.id,
          entry_date: todayIso,
          content: summary || '更新了今日心情小記',
        }).catch(() => {});
      }
    } catch (e) {
      showToast(`儲存小記失敗：${String(e)}`);
    }
  };

  const handleSendCheer = async (params: {
    cheerText: string;
    doodleBlob: Blob | null;
    doodleDataUrl: string | null;
  }) => {
    if (isDemo) {
      if (!workspace.partner) {
        showToast('請先至「設定」連動夥伴後再傳送便利貼喔！');
        return;
      }
      const item = {
        id: `cheer-${Date.now()}`,
        room_id: workspace.room?.id ?? 'demo-room',
        sender_id: workspace.profile.id,
        receiver_id: workspace.partner.id,
        entry_date: todayIso,
        kind: (params.doodleDataUrl ? 'cheer_doodle' : 'cheer_text') as
          | 'cheer_doodle'
          | 'cheer_text',
        content: params.cheerText || null,
        asset_url: params.doodleDataUrl,
        signed_asset_url: params.doodleDataUrl,
        created_at: new Date().toISOString(),
      };
      mutateDemo((prev) => ({
        ...prev,
        interactions: [item, ...prev.interactions],
      }));
      showToast('已貼上今日打氣便利貼！');
      return;
    }

    if (!workspace.room) {
      showToast('請先至「設定」建立或加入房間，才能傳送給對方喔！');
      return;
    }

    try {
      await uploadDoodleAndSend({
        userId: workspace.profile.id,
        roomId: workspace.room.id,
        entryDate: todayIso,
        cheerText: params.cheerText,
        doodleBlob: params.doodleBlob,
      });
      await refreshCloudWorkspace(workspace.profile.id);
      showToast('已傳送打氣便利貼給對方！');
    } catch (e) {
      showToast(`傳送失敗：${String(e)}`);
    }
  };

  // Interactive Create / Join / Leave Room (Works in BOTH Supabase & Demo mode!)
  const handleCreateRoom = async () => {
    if (isDemo) {
      const code = generateRandomInviteCode();
      mutateDemo((prev) => ({
        ...prev,
        room: {
          id: `demo-room-${Date.now()}`,
          invite_code: code,
          max_members: 2,
          anchor_timezone: 'Asia/Taipei',
          linked_since_date: null,
          anniversary_date: null,
          status: 'waiting',
        },
        partner: null,
        partnerIllustration: null,
        partnerTasks: [],
        partnerEntry: null,
        latestPoke: null,
      }));
      showToast(`已建立模擬房間（邀請碼 ${code}），可點下方按鈕模擬夥伴加入！`);
      return;
    }
    try {
      const created = await invokePairRoom('create');
      await refreshCloudWorkspace(workspace.profile.id);
      showToast(`房間已建立！邀請碼：${created?.invite_code ?? ''}`);
    } catch (e) {
      showToast(`建立房間失敗：${String(e)}`);
    }
  };

  const handleJoinRoom = async (code: string) => {
    if (isDemo) {
      const bundle = createDemoPartnerBundle(todayIso);
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, widget_view_mode: 'dual' },
        room: {
          id: `demo-room-${code}`,
          invite_code: code,
          max_members: 2,
          anchor_timezone: 'Asia/Taipei',
          linked_since_date: todayIso,
          anniversary_date: null,
          status: 'active',
        },
        partner: bundle.partner,
        partnerIllustration: bundle.partnerIllustration,
        partnerTasks: bundle.partnerTasks,
        partnerEntry: bundle.partnerEntry,
        interactions: [bundle.welcomeCheer],
        latestPoke: null,
      }));
      showToast(`已透過邀請碼 ${code} 與 兔兔 連動！回到主畫面可檢視雙方獨立年曆`);
      return;
    }
    try {
      await invokePairRoom('join', { inviteCode: code });
      await refreshCloudWorkspace(workspace.profile.id);
      showToast('連動成功！已開始計算兩人的連動天數');
    } catch (e) {
      showToast(`加入失敗：${String(e)}`);
    }
  };

  const handleSimulatePartnerJoin = () => {
    if (!isDemo || !workspace.room) return;
    const bundle = createDemoPartnerBundle(todayIso);
    mutateDemo((prev) => ({
      ...prev,
      profile: { ...prev.profile, widget_view_mode: 'dual' },
      room: prev.room
        ? { ...prev.room, status: 'active', linked_since_date: todayIso }
        : null,
      partner: bundle.partner,
      partnerIllustration: bundle.partnerIllustration,
      partnerTasks: bundle.partnerTasks,
      partnerEntry: bundle.partnerEntry,
      interactions: [bundle.welcomeCheer],
      latestPoke: null,
    }));
    showToast('夥伴「兔兔」已輸入邀請碼加入！現在為雙人連動狀態');
  };

  const handleLeaveRoom = async () => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, widget_view_mode: 'me' },
        room: null,
        partner: null,
        partnerIllustration: null,
        partnerTasks: [],
        partnerEntry: null,
        interactions: [],
        reactions: [],
        latestPoke: null,
      }));
      showToast('已解除雙人連動，回到單人獨立年曆模式');
      return;
    }

    try {
      await invokePairRoom('leave', { roomId: workspace.room?.id ?? null });
      await refreshCloudWorkspace(workspace.profile.id);
      showToast('已解除雙人連動，你的個人紀錄皆已保留');
    } catch (e) {
      showToast(`解除連動失敗：${String(e)}`);
    }
  };

  const handleUpdateProfile = async (fields: {
    display_name?: string;
    birthday?: string | null;
    app_bg_hex?: string | null;
    memoir_cover_title?: string | null;
    memoir_cover_design?: MemoirCoverDesign | null;
    daily_reminder_enabled?: boolean;
    daily_reminder_time?: string;
    quote_style?: QuoteStyle;
    character_prompt_desc?: string | null;
    widget_sync_code?: string;
    show_lunar?: boolean;
  }) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...fields },
        myIllustration:
          fields.quote_style && prev.myIllustration
            ? { ...prev.myIllustration, quote_text_snapshot: '' }
            : prev.myIllustration,
      }));
      return;
    }
    setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...fields } } : prev));
    try {
      await updateProfileFields(workspace.profile.id, fields);
    } catch (e) {
      showToast(`儲存失敗：${String(e)}`);
    }
  };

  const handleAddAnniversary = async (title: string, anniversaryDate: string) => {
    if (isDemo) {
      const created = {
        id: `anniv-${Date.now()}`,
        room_id: workspace.room?.id ?? null,
        owner_id: workspace.profile.id,
        title,
        anniversary_date: anniversaryDate,
      };
      mutateDemo((prev) => ({
        ...prev,
        anniversaries: [...prev.anniversaries, created].sort((a, b) =>
          a.anniversary_date.localeCompare(b.anniversary_date),
        ),
      }));
      showToast(`已新增紀念日：${title}`);
      return;
    }
    try {
      const created = await createRoomAnniversary({
        roomId: workspace.room?.id ?? null,
        ownerId: workspace.profile.id,
        title,
        anniversaryDate,
      });
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              anniversaries: [...prev.anniversaries, created].sort((a, b) =>
                a.anniversary_date.localeCompare(b.anniversary_date),
              ),
            }
          : prev,
      );
      showToast(`已新增紀念日：${title}`);
    } catch (e) {
      showToast(`新增紀念日失敗：${String(e)}`);
    }
  };

  const handleDeleteAnniversary = async (id: string) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        anniversaries: prev.anniversaries.filter((a) => a.id !== id),
      }));
      showToast('已移除紀念日');
      return;
    }
    setWorkspace((prev) =>
      prev ? { ...prev, anniversaries: prev.anniversaries.filter((a) => a.id !== id) } : prev,
    );
    try {
      await deleteRoomAnniversary(id);
      showToast('已移除紀念日');
    } catch (e) {
      showToast(`刪除紀念日失敗：${String(e)}`);
    }
  };

  const handleGenerateCharacterSheet = async (params: {
    blob: Blob;
    previewUrl: string;
    description: string;
  }) => {
    if (isDemo) {
      const persistedUrl = await blobToDataUrl(params.blob);
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, character_prompt_desc: params.description },
        characterSheetSignedUrl: persistedUrl,
      }));
      showToast('單機預覽已儲存角色參考圖；登入並設定 Gemini Key 後將自動生成雙視角設定圖！');
      return;
    }
    try {
      await uploadAndGenerateCharacterSheet({
        userId: workspace.profile.id,
        blob: params.blob,
        description: params.description,
      });
      await refreshCloudWorkspace(workspace.profile.id);
      showToast('專屬手繪角色設定圖生成完成！');
    } catch (e) {
      showToast(`角色生成失敗：${String(e)}`);
    }
  };

  const handleSaveMemoirCover = async (params: {
    title: string;
    design: MemoirCoverDesign;
    photoBlob: Blob | null;
  }) => {
    if (isDemo) {
      const persistedPhoto = params.photoBlob
        ? await blobToDataUrl(params.photoBlob)
        : workspace.memoirCoverPhotoSignedUrl;
      mutateDemo((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          memoir_cover_title: params.title,
          memoir_cover_design: params.design,
        },
        memoirCoverPhotoSignedUrl: persistedPhoto,
      }));
      showToast('已儲存回憶錄封面設計！');
      return;
    }

    try {
      let nextDesign: MemoirCoverDesign = { ...params.design };
      let nextSignedUrl = workspace.memoirCoverPhotoSignedUrl;

      if (params.photoBlob) {
        const uploaded = await uploadMemoirCoverPhoto({
          userId: workspace.profile.id,
          blob: params.photoBlob,
        });
        nextDesign = { ...nextDesign, photoPath: uploaded.path, iconType: 'photo' };
        nextSignedUrl = uploaded.signedUrl;
      }

      await updateProfileFields(workspace.profile.id, {
        memoir_cover_title: params.title,
        memoir_cover_design: nextDesign,
      });

      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                memoir_cover_title: params.title,
                memoir_cover_design: nextDesign,
              },
              memoirCoverPhotoSignedUrl: nextSignedUrl,
            }
          : prev,
      );
      showToast('已儲存回憶錄封面設計！');
    } catch (e) {
      showToast(`封面儲存失敗：${String(e)}`);
    }
  };

  const handleToggleReaction = async (
    targetType: ReactionTargetType,
    targetId: string,
    code: ReactionCode,
  ) => {
    const myId = workspace.profile.id;
    const existing = workspace.reactions.find(
      (r) =>
        r.target_type === targetType &&
        r.target_id === targetId &&
        r.user_id === myId &&
        r.reaction_code === code,
    );

    if (isDemo) {
      mutateDemo((prev) => {
        const nextReactions = existing
          ? prev.reactions.filter((r) => r.id !== existing.id)
          : [
              ...prev.reactions,
              {
                id: `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                room_id: prev.room?.id ?? 'demo-room',
                entry_date: todayIso,
                target_type: targetType,
                target_id: targetId,
                user_id: myId,
                reaction_code: code,
                created_at: new Date().toISOString(),
              },
            ];
        return { ...prev, reactions: nextReactions };
      });
      return;
    }

    if (!workspace.room) {
      showToast('完成雙人連動後就可以互相按表情囉！');
      return;
    }

    const tempId = `temp-react-${Date.now()}`;
    setWorkspace((prev) => {
      if (!prev) return prev;
      const nextReactions = existing
        ? prev.reactions.filter((r) => r.id !== existing.id)
        : [
            ...prev.reactions,
            {
              id: tempId,
              room_id: workspace.room!.id,
              entry_date: todayIso,
              target_type: targetType,
              target_id: targetId,
              user_id: myId,
              reaction_code: code,
              created_at: new Date().toISOString(),
            },
          ];
      return { ...prev, reactions: nextReactions };
    });

    try {
      const inserted = await toggleItemReaction({
        roomId: workspace.room.id,
        entryDate: todayIso,
        targetType,
        targetId,
        userId: myId,
        reactionCode: code,
        currentlyReacted: Boolean(existing),
      });
      if (inserted) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                reactions: prev.reactions.map((r) => (r.id === tempId ? inserted : r)),
              }
            : prev,
        );
      }
    } catch (e) {
      showToast(`表情送出失敗：${String(e)}`);
      await refreshCloudWorkspace(myId);
    }
  };

  const handleSendTestPush = async () => {
    try {
      await invokeRecordAction({ action: 'test_push' });
      showToast('已發送測試通知，請確認手機狀態列！');
    } catch (e) {
      showToast(`測試通知發送失敗：${String(e)}`);
    }
  };

  const handleSignOut = async () => {
    if (supabase && session) {
      await supabase.auth.signOut();
    }
    setDemoMode(false);
    setWorkspace(null);
    setActivePage('home');
  };

  const handleResetDemo = () => {
    const fresh = createDefaultDemoState();
    saveDemoState(fresh);
    setWorkspace(fresh);
    setActivePage('home');
    showToast('已重設單機示範資料');
  };

  return (
    <div className="app-shell">
      {activePage === 'home' && (
        <CalendarHomeView
          workspace={workspace}
          isDemoMode={isDemo}
          onStatusChange={handleStatusChange}
          onBgColorChange={handleBgColorChange}
          onViewModeChange={handleViewModeChange}
          onPoke={handlePoke}
          onSimulatePartnerPokeBack={isDemo ? handleSimulatePartnerPokeBack : undefined}
          onAddWin={handleAddWin}
          onDeleteWin={handleDeleteWin}
          onSaveEntry={handleSaveEntry}
          onToggleReaction={handleToggleReaction}
          onSignOut={handleSignOut}
          onNavigate={(page) => {
            setActivePage(page);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {activePage === 'memoir' && (
        <MemoirBookView
          workspace={workspace}
          isDemoMode={isDemo}
          onBack={() => {
            setActivePage('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSaveCoverDesign={handleSaveMemoirCover}
        />
      )}

      {activePage === 'doodle' && (
        <DoodleCheerView
          workspace={workspace}
          onBack={() => {
            setActivePage('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSendCheer={handleSendCheer}
          onToggleReaction={handleToggleReaction}
        />
      )}

      {activePage === 'settings' && (
        <SettingsView
          workspace={workspace}
          isDemoMode={isDemo}
          onBack={() => {
            setActivePage('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onSimulatePartnerJoin={isDemo ? handleSimulatePartnerJoin : undefined}
          onUpdateProfile={handleUpdateProfile}
          onAddAnniversary={handleAddAnniversary}
          onDeleteAnniversary={handleDeleteAnniversary}
          onGenerateCharacterSheet={handleGenerateCharacterSheet}
          onSendTestPush={!isDemo ? handleSendTestPush : undefined}
          onResetDemo={isDemo ? handleResetDemo : undefined}
          onNotify={showToast}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
