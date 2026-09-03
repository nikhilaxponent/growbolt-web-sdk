import type { Renderer } from './RendererInterface';
import { inlineRenderer } from './inline/InlineRenderer';
import { IframeRenderer } from './iframe/IframeRenderer';
import { ExternalBrowserRenderer } from './external-browser/ExternalBrowserRenderer';

export interface RendererConfig {
  renderMode?: 'inline' | 'iframe' | 'external-browser';
  offerwallUrl?: string;
}

export function createRenderer(config: RendererConfig): Renderer {
  if (config.renderMode === 'iframe') {
    return new IframeRenderer(config.offerwallUrl);
  }
  if (config.renderMode === 'external-browser') {
    return new ExternalBrowserRenderer(config.offerwallUrl);
  }
  return inlineRenderer;
}
