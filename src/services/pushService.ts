import { supabase } from './supabaseClient';

// Public VAPID key (safe to expose in client bundle per W3C Web Push spec)
const DEFAULT_VAPID_PUBLIC_KEY =
  'BI7ZGx0NQ4sXmWRsgqS5zJJ6SPUGqnDOycHXxZv1YuwWLyAsknJa8ONaQjT0t4CqjEKXwKS-xWER9-ksyoCdBts';

const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ||
  DEFAULT_VAPID_PUBLIC_KEY;

export type PushPermissionState =
  | 'unsupported'
  | 'ios_needs_install'
  | 'denied'
  | 'subscribed'
  | 'unsubscribed';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/i.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getWebPushStatus(): Promise<PushPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIosDevice() && !isStandalonePwa()) {
    return 'ios_needs_install';
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return 'unsubscribed';
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'subscribed' : 'unsubscribed';
  } catch {
    return 'unsubscribed';
  }
}

export async function enableWebPush(userId: string): Promise<void> {
  if (isIosDevice() && !isStandalonePwa()) {
    throw new Error('請先透過 Safari 底部「分享 → 加入主畫面」開啟 App，才能啟用 iOS 推播通知。');
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('目前瀏覽器不支援 Web Push 通知。');
  }

  // Must be called directly within user tap gesture for iOS Safari PWA
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('尚未允許通知權限，請至系統設定開啟本應用程式的通知權限。');
  }

  const reg = await navigator.serviceWorker.ready;
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  const p256dh = arrayBufferToBase64Url(subscription.getKey('p256dh'));
  const auth = arrayBufferToBase64Url(subscription.getKey('auth'));
  if (!p256dh || !auth) {
    throw new Error('無法取得瀏覽器加密推播金鑰，請重新整理後再試。');
  }

  if (supabase) {
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent.slice(0, 180),
      },
      { onConflict: 'user_id,endpoint' },
    );
    if (error) throw new Error(`儲存推播訂閱失敗：${error.message}`);
  }
}

export async function disableWebPush(userId: string): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (supabase) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('endpoint', endpoint);
    }
  }
}
