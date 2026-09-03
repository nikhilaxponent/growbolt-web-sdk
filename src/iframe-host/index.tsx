import React from 'react';
import { createRoot } from 'react-dom/client';
import { createGuestBridge } from '../bridge/GuestBridgeFactory';
import { PostMessageSDKService } from './PostMessageSDKService';
import { StandaloneSDKService } from './StandaloneSDKService';
import SDKContext from '../ui/context/SDKContext';
import SDKLauncher from '../ui/SDKLauncher';
import styles from '../ui/styles.css?inline';
import { injectCSS } from '../utils/dom';
import { getDefaultApiBaseUrl, getStandaloneApiBaseUrl } from '../config/runtime';

injectCSS('growbolt-sdk-styles', styles);

// Credentials arrive via query params (?apiKey=<key>&user_id=<val>) set by
// ExternalBrowserRenderer. Params stay in the URL so the link remains shareable.
const queryParams = new URLSearchParams(window.location.search);
const apiKey = queryParams.get('apiKey');
const userIdFromParams = queryParams.get('user_id');

if (apiKey) {
  // Mark document so CSS can target standalone-specific overrides.
  document.documentElement.setAttribute('data-gb-standalone', 'true');

  // external-browser standalone mode: the offerwall was opened by ExternalBrowserRenderer.
  // No postMessage bridge exists; calls go directly to the backend via SdkToken auth.
  const baseUrl = getStandaloneApiBaseUrl();
  const service = new StandaloneSDKService(apiKey, userIdFromParams, baseUrl);

  const container = document.getElementById('root');
  if (container === null) {
    throw new Error('[GrowBolt] #root not found in offerwall document.');
  }

  createRoot(container).render(
    <SDKContext.Provider value={service}>
      <SDKLauncher onClose={() => window.close()} />
    </SDKContext.Provider>,
  );
} else {
  // iframe / native WebView bridge mode (unchanged).
  const bridge = createGuestBridge();

  bridge.sendReady();

  bridge.waitForInit().then((initPayload) => {
    const service = new PostMessageSDKService(bridge, initPayload);

    const container = document.getElementById('root');
    if (container === null) {
      throw new Error('[GrowBolt] #root not found in offerwall document.');
    }

    createRoot(container).render(
      <SDKContext.Provider value={service}>
        <SDKLauncher onClose={() => bridge.sendClose()} />
      </SDKContext.Provider>,
    );

    bridge.sendAppReady();
  }).catch((err: unknown) => {
    console.error('[GrowBolt] Offerwall failed to initialize:', err);
  });
}
