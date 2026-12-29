import {
  CalendarDays,
  HeartHandshake,
  Loader2,
  PenTool,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  formatLocalIsoDate,
  getStatusMeta,
  type MoodCode,
  type QuoteStyle,
  type UserStatusCode,
  type ViewMode,
  type VisibilityMode,
} from './core/models';
import { AiStudioView } from './components/AiStudioView';
import { CalendarHomeView } from './components/CalendarHomeView';
import { DoodleCheerView } from './components/DoodleCheerView';
import { LoginView } from './components/LoginView';
import { PartnerSettingsView } from './components/PartnerSettingsView';
import {
  createDailyTask,
  createDefaultDemoState,
  deleteDailyTask,
  fetchSupabaseWorkspace,
  invokePairRoom,
  invokeRecordAction,
  loadDemoState,
  saveDemoState,
  toggleDailyTaskDone,
  updateProfileFields,
  updateRoomAnniversary,
  uploadAndGenerateCharacterSheet,
  uploadApprovedIllustration,
  uploadDoodleAndSend,
  upsertDailyEntry,
  type DuoWorkspaceState,
} from './services/duoService';
import { supabase } from './services/supabaseClient';

type TabKey = 'home' | 'studio' | 'doodle' | 'partner';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [demoMode, setDemoMode] = useState(false);

  const [workspace, setWorkspace] = useState<DuoWorkspaceState | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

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

  const refreshCloudWorkspace = useCallback(async (userId: string) => {
    setLoadingWorkspace(true);
    try {
      const data = await fetchSupabaseWorkspace(userId);
      setWorkspace(data);
    } catch (e) {
      showToast(`載入雲端資料失敗：${String(e)}`);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [showToast]);

  // Load workspace when signed in or demo mode enabled
  useEffect(() => {
    if (session?.user?.id) {
      refreshCloudWorkspace(session.user.id);
    } else if (demoMode) {
      setWorkspace(loadDemoState());
    } else {
      setWorkspace(null);
    }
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, () => {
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

  if (!workspace || (loadingWorkspace && !workspace)) {
    return (
      <div className="login-shell" style={{ alignItems: 'center' }}>
        <Loader2 size={28} className="spin" />
        <p className="section-hint">正在同步你的手繪年曆…</p>
      </div>
    );
  }

  const isDemo = demoMode || !session;
  const todayIso = formatLocalIsoDate();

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
      showToast(`狀態已切換為：${meta.emoji} ${label}`);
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
      showToast(`已同步狀態：${meta.emoji} ${label}`);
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

  const handlePoke = async () => {
    const newPoke = {
      id: `poke-${Date.now()}`,
      room_id: workspace.room?.id ?? 'solo',
      sender_id: workspace.profile.id,
      receiver_id: workspace.partner?.id ?? null,
      entry_date: todayIso,
      kind: 'poke' as const,
      content: null,
      asset_url: null,
      created_at: new Date().toISOString(),
    };

    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        interactions: [newPoke, ...prev.interactions],
      }));
      return;
    }

    if (!workspace.room) {
      showToast('配對房間後，戳一下就會即時通知對方喔！');
      return;
    }

    setWorkspace((prev) =>
      prev ? { ...prev, interactions: [newPoke, ...prev.interactions] } : prev,
    );
    try {
      await invokeRecordAction({
        action: 'poke',
        room_id: workspace.room.id,
        entry_date: todayIso,
      });
    } catch (e) {
      showToast(`戳一下失敗：${String(e)}`);
    }
  };

  const handleSaveQuote = async (quoteText: string) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, latest_quote_text: quoteText },
      }));
      return;
    }
    setWorkspace((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, latest_quote_text: quoteText } } : prev,
    );
    try {
      await updateProfileFields(workspace.profile.id, { latest_quote_text: quoteText });
    } catch {
      // ignore minor failure
    }
  };

  const handleAddTask = async (title: string, visibility: VisibilityMode) => {
    if (isDemo) {
      const created = {
        id: `task-${Date.now()}`,
        user_id: workspace.profile.id,
        entry_date: todayIso,
        title,
        is_done: false,
        is_pinned_widget: true,
        visibility,
        sort_order: workspace.tasks.length,
      };
      mutateDemo((prev) => ({ ...prev, tasks: [...prev.tasks, created] }));
      return;
    }
    try {
      const created = await createDailyTask({
        userId: workspace.profile.id,
        entryDate: todayIso,
        title,
        visibility,
        sortOrder: workspace.tasks.length,
      });
      setWorkspace((prev) => (prev ? { ...prev, tasks: [...prev.tasks, created] } : prev));
    } catch (e) {
      showToast(`新增小事失敗：${String(e)}`);
    }
  };

  const handleToggleTask = async (taskId: string, isDone: boolean) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, is_done: isDone } : t)),
      }));
      return;
    }
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, is_done: isDone } : t)),
          }
        : prev,
    );
    try {
      await toggleDailyTaskDone(taskId, isDone);
    } catch (e) {
      showToast(`更新小事失敗：${String(e)}`);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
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
      await deleteDailyTask(taskId);
    } catch (e) {
      showToast(`刪除小事失敗：${String(e)}`);
    }
  };

  const handleSaveEntry = async (payload: {
    mood: MoodCode | null;
    reflection: string;
    visibility: VisibilityMode;
  }) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        entry: {
          id: prev.entry?.id ?? `entry-${Date.now()}`,
          user_id: prev.profile.id,
          entry_date: todayIso,
          mood: payload.mood,
          reflection: payload.reflection.trim() || null,
          reflection_visibility: payload.visibility,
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
        visibility: payload.visibility,
      });
      setWorkspace((prev) => (prev ? { ...prev, entry: saved } : prev));
      showToast('已儲存今日心情小記');
    } catch (e) {
      showToast(`儲存小記失敗：${String(e)}`);
    }
  };

  const handleApproveIllustration = async (params: {
    blob: Blob;
    previewUrl: string;
    quoteText: string;
    holidayTag: string | null;
    illustrationId?: string;
  }) => {
    if (isDemo) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(params.blob);
      });
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, latest_quote_text: params.quoteText },
        illustration: {
          id: `illus-${Date.now()}`,
          room_id: prev.room?.id ?? null,
          owner_id: prev.profile.id,
          entry_date: todayIso,
          quote_text_snapshot: params.quoteText,
          holiday_tag: params.holidayTag,
          prompt_script: null,
          raw_image_url: null,
          processed_png_url: dataUrl,
          signed_image_url: dataUrl,
          status: 'approved',
          reroll_count: 0,
          model_used: 'local-cutout',
        },
      }));
      showToast('已將透明去背插畫套用到今日年曆！');
      setActiveTab('home');
      return;
    }

    await uploadApprovedIllustration({
      userId: workspace.profile.id,
      roomId: workspace.room?.id ?? null,
      entryDate: todayIso,
      blob: params.blob,
      illustrationId: params.illustrationId,
      quoteText: params.quoteText,
      holidayTag: params.holidayTag,
    });
    await updateProfileFields(workspace.profile.id, { latest_quote_text: params.quoteText });
    await refreshCloudWorkspace(workspace.profile.id);
    showToast('已套用並同步今日插畫給雙方！');
    setActiveTab('home');
  };

  const handleSendCheer = async (params: {
    cheerText: string;
    doodleBlob: Blob | null;
    doodleDataUrl: string | null;
  }) => {
    if (isDemo) {
      const item = {
        id: `cheer-${Date.now()}`,
        room_id: workspace.room?.id ?? 'demo-room',
        sender_id: workspace.profile.id,
        receiver_id: workspace.partner?.id ?? null,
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
      showToast('請先至「雙人設定」建立或加入房間，才能傳送給對方喔！');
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

  const handleCreateRoom = async () => {
    if (isDemo) {
      showToast('單機預覽模式已內建範例房間 DUO826；登入 Google 即可建立真實連動房間！');
      return;
    }
    try {
      const created = await invokePairRoom('create');
      await refreshCloudWorkspace(workspace.profile.id);
      showToast(`房間已建立！邀請碼：${created.invite_code}`);
    } catch (e) {
      showToast(`建立房間失敗：${String(e)}`);
    }
  };

  const handleJoinRoom = async (code: string) => {
    if (isDemo) {
      showToast('登入 Google 帳號後即可輸入真實 6 碼邀請碼與另一半同步！');
      return;
    }
    try {
      await invokePairRoom('join', code);
      await refreshCloudWorkspace(workspace.profile.id);
      showToast('配對成功！開始計算兩人的連動天數 ✨');
    } catch (e) {
      showToast(`加入失敗：${String(e)}`);
    }
  };

  const handleUpdateProfile = async (fields: {
    display_name?: string;
    birthday?: string | null;
    quote_style?: QuoteStyle;
    show_lunar?: boolean;
  }) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...fields },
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

  const handleUpdateAnniversary = async (date: string | null) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        room: prev.room ? { ...prev.room, anniversary_date: date } : null,
      }));
      return;
    }
    if (!workspace.room) return;
    setWorkspace((prev) =>
      prev && prev.room ? { ...prev, room: { ...prev.room, anniversary_date: date } } : prev,
    );
    try {
      await updateRoomAnniversary(workspace.room.id, date);
    } catch (e) {
      showToast(`紀念日儲存失敗：${String(e)}`);
    }
  };

  const handleGenerateCharacterSheet = async (params: {
    blob: Blob;
    previewUrl: string;
    description: string;
  }) => {
    if (isDemo) {
      mutateDemo((prev) => ({
        ...prev,
        profile: { ...prev.profile, character_prompt_desc: params.description },
        characterSheetSignedUrl: params.previewUrl,
      }));
      showToast('單機預覽已暫存角色參考圖；登入並設定 Gemini Key 後將自動生成雙視角設定圖！');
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

  const handleSignOut = async () => {
    if (supabase && session) {
      await supabase.auth.signOut();
    }
    setDemoMode(false);
    setWorkspace(null);
  };

  const handleResetDemo = () => {
    const fresh = createDefaultDemoState();
    saveDemoState(fresh);
    setWorkspace(fresh);
    showToast('已重設單機示範資料');
  };

  return (
    <div className="app-shell">
      {activeTab === 'home' && (
        <CalendarHomeView
          workspace={workspace}
          isDemoMode={isDemo}
          onStatusChange={handleStatusChange}
          onBgColorChange={handleBgColorChange}
          onViewModeChange={handleViewModeChange}
          onPoke={handlePoke}
          onSaveQuote={handleSaveQuote}
          onAddTask={handleAddTask}
          onToggleTask={handleToggleTask}
          onDeleteTask={handleDeleteTask}
          onSaveEntry={handleSaveEntry}
          onSignOut={handleSignOut}
          onGoToPartnerTab={() => setActiveTab('partner')}
        />
      )}

      {activeTab === 'studio' && (
        <AiStudioView
          workspace={workspace}
          isDemoMode={isDemo}
          onApproveIllustration={handleApproveIllustration}
        />
      )}

      {activeTab === 'doodle' && (
        <DoodleCheerView workspace={workspace} onSendCheer={handleSendCheer} />
      )}

      {activeTab === 'partner' && (
        <PartnerSettingsView
          workspace={workspace}
          isDemoMode={isDemo}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onUpdateProfile={handleUpdateProfile}
          onUpdateAnniversary={handleUpdateAnniversary}
          onGenerateCharacterSheet={handleGenerateCharacterSheet}
          onResetDemo={isDemo ? handleResetDemo : undefined}
          onNotify={showToast}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite" className="toast">
          {toast}
        </div>
      )}

      <nav className="bottom-nav" aria-label="主導覽列">
        <button
          id="nav-home"
          type="button"
          className={`nav-item ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          <CalendarDays size={20} />
          <span>今日年曆</span>
        </button>
        <button
          id="nav-studio"
          type="button"
          className={`nav-item ${activeTab === 'studio' ? 'active' : ''}`}
          onClick={() => setActiveTab('studio')}
        >
          <Sparkles size={20} />
          <span>AI 工作室</span>
        </button>
        <button
          id="nav-doodle"
          type="button"
          className={`nav-item ${activeTab === 'doodle' ? 'active' : ''}`}
          onClick={() => setActiveTab('doodle')}
        >
          <PenTool size={20} />
          <span>打氣便利貼</span>
        </button>
        <button
          id="nav-partner"
          type="button"
          className={`nav-item ${activeTab === 'partner' ? 'active' : ''}`}
          onClick={() => setActiveTab('partner')}
        >
          <HeartHandshake size={20} />
          <span>雙人設定</span>
        </button>
      </nav>
    </div>
  );
}
export default App;
