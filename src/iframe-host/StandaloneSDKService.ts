/* eslint-disable @typescript-eslint/no-explicit-any */
import ApiClient from '../services/api/apiClient';
import type { SDKService } from '../types/service';
import type { SDKConfig, EventPayload } from '../types/sdk';

/**
 * StandaloneSDKService — used by the offerwall in external-browser mode.
 *
 * The page is opened with credentials in the URL fragment (#st=<key>&sub4=<val>).
 * The fragment is consumed immediately by index.tsx (never reaches the server),
 * and this service receives the extracted values directly.
 *
 * API calls use Authorization: SdkToken <key> — identical to the normal WebView
 * SDK auth. No backend changes required.
 *
 * emit() is a no-op: the external browser is a separate OS process; there is no
 * channel back to the host SDK for in-offerwall events.
 */
export class StandaloneSDKService implements SDKService {
  private api: ApiClient;
  private token: string;

  readonly sub4: string | null;
  readonly sessionId: string | null = null;
  readonly config: SDKConfig | null;

  constructor(sdkTokenKey: string, sub4: string | null, baseUrl: string) {
    this.token = sdkTokenKey;
    this.sub4 = sub4;
    this.config = { apiKey: sdkTokenKey, baseUrl };
    this.api = new ApiClient({ baseUrl });
  }

  private get authHeaders(): Record<string, string> {
    return { Authorization: `SdkToken ${this.token}` };
  }

  async listOffers(options?: {
    forceRefresh?: boolean;
    search?: string;
    category?: string;
    tag?: string;
    os?: string;
  }): Promise<unknown[]> {
    const params = new URLSearchParams();
    if (options?.search) params.append('search', options.search);
    if (options?.category) params.append('category', options.category);
    if (options?.tag) params.append('tag', options.tag);
    if (options?.os) params.append('os', options.os);
    const q = params.toString();
    const path = q ? `/api/v1/sdk/offers/?${q}` : '/api/v1/sdk/offers/';
    const resp = (await this.api.get(path, { headers: this.authHeaders })) as any;
    if (resp && Array.isArray(resp.offers)) return resp.offers;
    if (resp && Array.isArray(resp.results)) return resp.results;
    if (Array.isArray(resp)) return resp;
    return [];
  }

  async listCategories(_options?: { forceRefresh?: boolean }): Promise<unknown[]> {
    const resp = (await this.api.get('/api/v1/sdk/offers/categories/', {
      headers: this.authHeaders,
    })) as any;
    if (resp && Array.isArray(resp.categories)) return resp.categories;
    if (Array.isArray(resp)) return resp;
    return [];
  }

  getOfferDetails(offerId: string): Promise<unknown> {
    return this.api.get(`/api/v1/sdk/offers/${encodeURIComponent(offerId)}/`, {
      headers: this.authHeaders,
    });
  }

  getOngoing(params: { sub4?: string; tab: string }): Promise<unknown> {
    const { tab } = params;
    const q = `?tab=${encodeURIComponent(tab)}`;
    return this.api.get(`/api/v1/sdk/ongoing/${q}`, { headers: this.authHeaders });
  }

  redeemOffer(offerId: string): Promise<unknown> {
    const body = this.sub4 ? { sub4: this.sub4 } : undefined;
    return this.api.post(
      `/api/v1/sdk/offers/${encodeURIComponent(offerId)}/redeem/`,
      body,
      { headers: this.authHeaders },
    );
  }

  emit(_event: string, _payload?: EventPayload): void {
    // No-op: no channel exists from the external browser back to the host SDK.
    // offer_click and other in-offerwall events are not forwarded in this mode.
  }
}
