/**
 * SKY Editor: 让打包/解包整合页的亮暗模式、语言与主题色跟随编辑器（scratch-gui）。
 *
 * 编辑器打开本页面时，会在 iframe 地址上通过 theme / locale / accent 参数传入初始值；
 * 之后编辑器内的主题/语言/主题色发生变化时，通过
 * postMessage({p4: {type: 'editor-sync', theme, locale, accent}}) 持续同步。
 *
 * accent 为编辑器当前的 --sky-accent（可能是 rgb(...) 或 #hex）。本页会校验颜色格式，
 * 并据此派生 hover / active / soft / on-accent 令牌，确保打包器与解包器始终使用
 * SKYEditor 当前主题色，而不是旧的默认红色。未传入 accent（或值非法）时保留 CSS
 * 默认主题色（SKYEditor 默认 #4083fb）。
 */
import {theme, themeControlledByEditor} from './stores';
import {locale} from '../locales';

const ACCENT_TOKEN_NAMES = [
  '--sky-accent',
  '--sky-accent-hover',
  '--sky-accent-active',
  '--sky-accent-soft',
  '--sky-on-accent'
];
const LIGHT_ACCENT_SURFACE = [255, 255, 255];
const DARK_ACCENT_SURFACE = [23, 27, 33];
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

let activeTheme = null;
let activeAccent = null;

const normalizeTheme = (value) => {
  if (value === 'dark') {
    return 'dark';
  }
  if (value === 'light') {
    return 'light';
  }
  return null;
};

const clampChannel = (value) => Math.max(0, Math.min(255, Math.round(value)));

const rgbToCss = (rgb) => `rgb(${rgb.map(clampChannel).join(', ')})`;

const mixRgb = (from, to, amount) => from.map((channel, index) => (
  channel + ((to[index] - channel) * amount)
));

const luminanceFromRgb = (rgb) => {
  const [r, g, b] = rgb.map((channel) => {
    const value = clampChannel(channel) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
};

// 与编辑器 guiHelpers.textOnAccentRgb 保持同一判定，亮主题色自动改用深色文字
const textOnAccentRgb = (rgb) => (luminanceFromRgb(rgb) <= 0.35 ? '#ffffff' : '#1e2430');

/**
 * 将外部传入的 accent 解析成不透明 RGB。
 * 只接受 hex / rgb() / rgba() / hsl() / hsla() 的安全颜色字面量，
 * 经浏览器归一化后再校验 alpha 与通道范围，返回 null 表示忽略该值。
 */
const parseAccentColor = (value) => {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    return null;
  }
  if (!/^(?:#[0-9a-f]{3}(?:[0-9a-f]{3})?|(?:rgba?|hsla?)\([\d.,%\s/deg]+\))$/i.test(trimmed)) {
    return null;
  }
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  const probe = document.createElement('span');
  probe.style.display = 'none';
  probe.style.color = '';
  probe.style.color = trimmed;
  if (!probe.style.color) {
    return null;
  }
  document.documentElement.appendChild(probe);
  const computed = window.getComputedStyle(probe).color;
  probe.remove();
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(computed);
  if (!match) {
    return null;
  }
  let alpha = 1;
  if (match[4]) {
    alpha = match[4].endsWith('%') ? parseFloat(match[4]) / 100 : parseFloat(match[4]);
  }
  if (!Number.isFinite(alpha) || alpha < 0.999) {
    return null;
  }
  const rgb = [match[1], match[2], match[3]].map(Number);
  if (rgb.some((channel) => !Number.isFinite(channel))) {
    return null;
  }
  return rgb.map(clampChannel);
};

const resolveTheme = () => {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('theme');
    if (attr === 'dark' || attr === 'light') {
      return attr;
    }
  }
  return activeTheme || 'light';
};

const renderAccentTokens = () => {
  const rootStyle = document.documentElement.style;
  if (!activeAccent) {
    ACCENT_TOKEN_NAMES.forEach((name) => rootStyle.removeProperty(name));
    return;
  }
  const isDark = resolveTheme() === 'dark';
  const accent = activeAccent;
  const hover = mixRgb(accent, isDark ? WHITE : BLACK, 0.08);
  const active = mixRgb(accent, BLACK, isDark ? 0.14 : 0.16);
  const soft = isDark ?
    mixRgb(DARK_ACCENT_SURFACE, accent, 0.10) :
    mixRgb(LIGHT_ACCENT_SURFACE, accent, 0.10);
  rootStyle.setProperty('--sky-accent', rgbToCss(accent));
  rootStyle.setProperty('--sky-accent-hover', rgbToCss(hover));
  rootStyle.setProperty('--sky-accent-active', rgbToCss(active));
  rootStyle.setProperty('--sky-accent-soft', rgbToCss(soft));
  rootStyle.setProperty('--sky-on-accent', textOnAccentRgb(accent));
};

const applyAccent = (accentValue) => {
  if (accentValue === undefined) {
    return;
  }
  // null / 空字符串表示回到默认主题色；非空但非法的值直接忽略，避免注入任意 CSS
  if (accentValue === null || accentValue === '') {
    activeAccent = null;
    renderAccentTokens();
    return;
  }
  const parsed = parseAccentColor(accentValue);
  if (!parsed) {
    return;
  }
  activeAccent = parsed;
  renderAccentTokens();
};

const applyEditorState = (themeValue, localeValue, accentValue) => {
  const normalizedTheme = normalizeTheme(themeValue);
  if (normalizedTheme) {
    // 编辑器接管后，本页不再记忆主题/语言
    activeTheme = normalizedTheme;
    themeControlledByEditor.value = true;
    theme.set(normalizedTheme);
  }
  if (localeValue) {
    locale.set(String(localeValue));
    // 语言由编辑器接管，清除本页语言记忆，避免独立打开时残留编辑器的语言
    try {
      localStorage.removeItem('P4.locale');
    } catch (e) {
      // ignore
    }
  }
  if (accentValue !== undefined) {
    applyAccent(accentValue);
  } else if (normalizedTheme && activeAccent) {
    // 旧版宿主只同步主题名时，主题色令牌也要随明暗重新派生
    renderAccentTokens();
  }
};

const getAllowedOrigin = () => {
  const importFrom = new URLSearchParams(location.search).get('import_from');
  if (importFrom) {
    return importFrom.replace(/\/+$/, '');
  }
  return window.location.origin;
};

const initEditorSync = () => {
  const searchParams = new URLSearchParams(location.search);
  applyEditorState(searchParams.get('theme'), searchParams.get('locale'), searchParams.get('accent'));

  // P4 挂载后会根据 system/light/dark 在 <html> 上写 theme 属性；
  // 未通过编辑器传入明暗（独立打开且主题色来自 URL）时，也要重算一套对应的派生令牌。
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      if (activeAccent) {
        renderAccentTokens();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['theme']
    });
  }

  const allowedOrigin = getAllowedOrigin();
  window.addEventListener('message', (event) => {
    if (event.origin !== allowedOrigin) {
      return;
    }
    const data = event.data && event.data.p4;
    if (!data || data.type !== 'editor-sync') {
      return;
    }
    applyEditorState(data.theme, data.locale, data.accent);
  });

  // 反向握手：主动向编辑器索取一次当前主题/语言/主题色。
  // 避免 iframe 加载完成的那一刻恰好错过编辑器的同步消息，导致首屏状态不一致。
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({p4: {type: 'request-editor-state'}}, allowedOrigin);
  }
};

export default initEditorSync;