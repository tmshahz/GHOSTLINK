/**
 * Desktop DOM overlay. Kept minimal on purpose (brief §7): pairing screen,
 * phone-offline pill, a tiny contextual prompt, subtitles, uplink tint, end screens,
 * optional desktop phone fallback, and a dev debug panel.
 */
import QRCode from 'qrcode';
import type { LinkStatus } from '../../shared/relayClient';
import { RELAY_INFO_PATH, type RelayInfo } from '../../shared/relayProtocol';

// Prefer the full companion as soon as the v3 phone ships on this branch.
const fullCompanion = Object.keys(import.meta.glob('../../phone/hacking/QuickHack.tsx')).length > 0;
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export class Overlay {
  private pairing = $('#pairing');
  private qr = $<HTMLCanvasElement>('#qr');
  private codeEl = $('#pair-code');
  private urlEl = $('#pair-url');
  private statusEl = $('#pair-status');
  private pill = $('#link-pill');
  private prompt = $('#prompt');
  private subtitle = $('#subtitle');
  private uplink = $('#uplink');
  private end = $('#end');
  private debugEl = $('#debug');
  private kit = $('#kit');
  private kitTimer = 0;
  private pillTimer = 0;
  private fallback = $('#fallback');
  private fallbackFrame = $<HTMLIFrameElement>('#fallback-frame');
  private networkBase: string | null = null;
  private code: string | null = null;
  private status: LinkStatus = 'connecting';

  constructor() {
    fetch(RELAY_INFO_PATH)
      .then((r) => r.json() as Promise<RelayInfo>)
      .then((info) => {
        this.networkBase = info.networkUrls[0] ?? null;
        this.renderPairing();
      })
      .catch(() => this.renderPairing());
  }

  get pairingVisible() {
    return !this.pairing.hidden;
  }

  hidePairing() {
    this.pairing.hidden = true;
  }

  setCode(code: string) {
    this.code = code;
    this.renderPairing();
  }

  setStatus(s: LinkStatus) {
    this.status = s;
    const text: Record<LinkStatus, string> = {
      connecting: 'Opening secure channel…',
      waiting: 'Waiting for your phone',
      linked: 'LINK ESTABLISHED',
      offline: 'Channel lost — retrying…',
      error: 'Link error',
    };
    this.statusEl.textContent = text[s];
    this.statusEl.dataset.state = s;
    this.refreshPill();
    this.pill.textContent = s === 'offline' || s === 'connecting' ? 'GHOSTLINK OFFLINE' : 'PHONE NOT LINKED';
  }

  refreshPill() {
    clearTimeout(this.pillTimer);
    this.pill.hidden = this.status === 'linked' || this.pairingVisible;
    if (!this.pill.hidden)
      this.pillTimer = window.setTimeout(() => {
        this.pill.hidden = true;
      }, 3200);
  }

  setPrompt(text: string | null) {
    this.prompt.hidden = !text;
    if (text) this.prompt.textContent = text;
  }

  setSubtitle(text: string | null) {
    this.subtitle.hidden = !text;
    if (text) this.subtitle.textContent = text;
  }

  /** Brief item-selection indicator, fades after a moment. */
  flashKit(text: string) {
    if (this.kit.textContent !== text) this.kit.textContent = text;
    this.kit.classList.add('on');
    clearTimeout(this.kitTimer);
    this.kitTimer = window.setTimeout(() => this.kit.classList.remove('on'), 2200);
  }

  setUplink(on: boolean) {
    this.uplink.classList.toggle('on', on);
  }

  showEnd(kind: 'complete' | 'failed', detail: string) {
    // Return keyboard focus from the embedded phone so R can restart.
    if (this.fallbackVisible) window.focus();
    this.end.hidden = false;
    this.end.dataset.kind = kind;
    $('#end-title').textContent = kind === 'complete' ? 'MISSION COMPLETE' : 'OPERATION COMPROMISED';
    $('#end-detail').textContent = detail;
  }

  private desktop = document.createElement('div');
  private closeLink?: () => void;
  private takeoverUntil = 0;

  get fallbackVisible() {
    return !this.fallback.hidden;
  }

  /** Short message in the corner pill, then back to the link state. */
  notice(text: string, ms = 2600) {
    clearTimeout(this.pillTimer);
    this.pill.textContent = text;
    this.pill.hidden = false;
    this.pillTimer = window.setTimeout(() => this.setStatus(this.status), ms);
  }

  async toggleFallback(alternate = false) {
    const phone = fullCompanion !== alternate;
    if (!this.code) return;
    if (!this.fallback.hidden) {
      this.fallback.hidden = true;
      this.closeLink?.();
      this.closeLink = undefined;
      this.fallbackFrame.removeAttribute('src');
      window.focus();
      return;
    }
    // A real phone is linked: opening the desktop phone joins the room as the phone and the
    // relay drops the real one. Ask for a second press so a stray P can't cost the player
    // their phone mid-mission.
    const now = performance.now();
    if (this.status === 'linked' && now > this.takeoverUntil) {
      this.takeoverUntil = now + 2500;
      this.notice('PHONE LINKED · P AGAIN TO MOVE IT HERE');
      return;
    }
    this.takeoverUntil = 0;
    document.exitPointerLock?.();
    this.fallback.hidden = false;
    this.fallbackFrame.hidden = !phone;
    this.desktop.hidden = phone;
    if (phone) {
      this.fallbackFrame.onload = () => {
        this.fallbackFrame.contentWindow?.addEventListener('keydown', (e) => {
          if (e.code === 'KeyP' && !e.repeat && !this.fallback.hidden) void this.toggleFallback();
        });
      };
      this.fallbackFrame.src = `/phone.html?code=${this.code}&embedded=1`;
      return;
    }
    this.fallback.append(this.desktop);
    this.desktop.className = 'desktop-link';
    const { mountLink } = await import('./desktopLink');
    if (!this.fallback.hidden) this.closeLink = mountLink(this.desktop, this.code, () => document.exitPointerLock?.());
  }

  toggleDebug(): boolean {
    this.debugEl.hidden = !this.debugEl.hidden;
    return !this.debugEl.hidden;
  }

  setDebugText(t: string) {
    if (!this.debugEl.hidden) this.debugEl.textContent = t;
  }

  private renderPairing() {
    if (!this.code) return;
    this.codeEl.textContent = this.code;
    const base = this.networkBase ?? location.origin;
    const url = `${base}/phone.html?code=${this.code}`;
    this.urlEl.textContent = url.replace(/^https?:\/\//, '');
    QRCode.toCanvas(this.qr, url, { margin: 1, width: 196, color: { dark: '#cfefff', light: '#0b1117' } }).catch(() => {});
    if (!this.networkBase && /localhost|127\.0\.0\.1/.test(location.hostname)) {
      this.urlEl.textContent += '  (no LAN address found — is Wi-Fi on?)';
    }
  }
}
