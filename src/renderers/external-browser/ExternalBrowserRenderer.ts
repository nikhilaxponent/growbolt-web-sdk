import type { Renderer } from '../RendererInterface';
import type { SDKService } from '../../types/service';
import { sdkState } from '../../core/state/sdkState';
import { emitter } from '../../core/events/emitter';
import { logger } from '../../services/logger/logger';
import { openExternalUrl } from '../../utils/openExternal';
import { DEFAULT_OFFERWALL_URL } from '../iframe/IframeRenderer';

/**
 * ExternalBrowserRenderer — renderMode: "external-browser"
 *
 * Opens the GrowBolt Offerwall in the OS system browser instead of inside the
 * WebView. Designed for Android WebView, iOS WKWebView, and React Native WebView
 * hosts that want the user to interact with the offerwall in their default browser.
 *
 * Credential transport — query param approach:
 *   The SdkToken key and user_id are passed as query params, e.g.:
 *     offerwall.html?app_id=<key>&user_id=<val>
 *   The offerwall JS reads and immediately wipes them via history.replaceState
 *   so the address bar shows a clean URL within ~50ms.
 *
 * Limitations (fire-and-forget — inherent to cross-process rendering):
 *   - widget_opened fires when the URL is handed to the OS, not when the page loads.
 *   - widget_closed fires on visibilitychange (user returns to app), not on GB_CLOSE.
 *   - offer_click and other in-offerwall events are NOT forwarded back to the host SDK.
 */
export class ExternalBrowserRenderer implements Renderer {
  private offerwallUrl: string;
  private visibilityListener: (() => void) | null = null;

  constructor(offerwallUrl?: string) {
    this.offerwallUrl = offerwallUrl ?? DEFAULT_OFFERWALL_URL;
  }

  open(service: SDKService, _opts?: { url?: string }): void {
    try {
      const apiKey = sdkState.config?.apiKey;
      if (!apiKey) throw new Error('SDK not initialized — call GrowBolt.init() first');

      const launchUrl = new URL(this.offerwallUrl);
      launchUrl.searchParams.set('apiKey', String(apiKey));
      if (service.sub4) launchUrl.searchParams.set('user_id', service.sub4);

      const opened = openExternalUrl(launchUrl.toString());
      if (!opened) {
        throw new Error('Could not open external browser — no native bridge and popup was blocked');
      }

      sdkState.widgetOpen = true;
      emitter.emit('widget_opened');
      logger.info('[ExternalBrowserRenderer] Offerwall opened in external browser');

      // Detect user returning to the app via page visibility change.
      const onVisible = () => {
        if (document.visibilityState === 'visible') {
          document.removeEventListener('visibilitychange', onVisible);
          this.visibilityListener = null;
          this.close();
        }
      };
      this.visibilityListener = onVisible;
      document.addEventListener('visibilitychange', onVisible);
    } catch (err) {
      logger.error('[ExternalBrowserRenderer] Failed to open external browser', err);
    }
  }

  close(): void {
    if (this.visibilityListener !== null) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    if (sdkState.widgetOpen) {
      sdkState.widgetOpen = false;
      emitter.emit('widget_closed');
      logger.debug('[ExternalBrowserRenderer] widget_closed emitted');
    }
  }

  destroy(): void {
    this.close();
  }
}
