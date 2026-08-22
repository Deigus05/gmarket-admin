import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export type AdminAlertKind = 'chat' | 'order' | 'seller';

export type AdminAlert = {
  id: string;
  kind: AdminAlertKind;
  title: string;
  body: string;
  at: number;
};

let nativeReady = false;
let nextNativeId = Math.floor(Date.now() % 100000);

export async function requestAdminNotifyPermission() {
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.requestPermissions();
      nativeReady = true;
      return;
    }
  } catch (error) {
    console.warn('Permissão de notificação nativa:', error);
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      /* ignore */
    }
  }
}

export function playAlertSound() {
  try {
    const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    void ctx.resume();
  } catch {
    /* ignore */
  }
}

export async function pushSystemNotification(alert: AdminAlert) {
  playAlertSound();
  try {
    if (Capacitor.isNativePlatform()) {
      if (!nativeReady) {
        await LocalNotifications.requestPermissions();
        nativeReady = true;
      }
      nextNativeId = (nextNativeId + 1) % 2147483646 || 1;
      await LocalNotifications.schedule({
        notifications: [{
          id: nextNativeId,
          title: alert.title,
          body: alert.body,
          extra: { kind: alert.kind, id: alert.id },
          schedule: { at: new Date(Date.now() + 250) },
        }],
      });
      return;
    }
  } catch (error) {
    console.warn('Notificação nativa:', error);
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification(alert.title, { body: alert.body, tag: alert.id });
      window.setTimeout(() => n.close(), 8000);
    } catch {
      /* ignore */
    }
  }
}
