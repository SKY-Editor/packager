<script>
  /*
    SKY Editor 统一设计令牌（Design Tokens）
    ------------------------------------------------------------
    纯色体系：不使用任何渐变、不使用玻璃拟态（backdrop-filter / 半透明毛玻璃）。
    只提供三类可复用资产：
      1. CSS 自定义属性（配色 / 圆角 / 间距 / 字号 / 阴影 / 过渡）
      2. .sky-btn 及其变体（按钮基类，含 hover / active 动效反馈）
      3. .sky-card / .sky-inline-btn / .sky-field 等基础元素类
    使用方式：在任意页面或组件内渲染一次 <DesignTokens />（P4.svelte 已渲染），
    之后所有子组件（含 PackagerOptions 等设置项页面）都可以直接使用这些变量与基类。
  */
</script>

<style>
  :global(:root) {
    /* ---------- 配色（亮色，纯色） ---------- */
    --sky-bg: #f6f7f9;
    --sky-surface: #ffffff;
    --sky-surface-muted: #f2f4f7;
    --sky-border: #e5e8ee;
    --sky-border-strong: #d3d9e2;
    --sky-text: #11161d;
    --sky-text-muted: #5d6878;
    /* 主题强调色：独立打开时回退到 SKYEditor 默认主题色；内嵌编辑器时由 editor-sync.js 按宿主 --sky-accent 实时覆盖 */
    --sky-accent: #4083fb;
    --sky-accent-hover: #3b79e7;
    --sky-accent-active: #366ed3;
    --sky-accent-soft: #ecf3ff;
    --sky-on-accent: #ffffff;

    /* ---------- 圆角 ---------- */
    --sky-radius-sm: 8px;
    --sky-radius-md: 10px;
    --sky-radius-lg: 14px;
    --sky-radius-xl: 18px;
    --sky-radius-pill: 999px;

    /* ---------- 间距 ---------- */
    --sky-space-1: 4px;
    --sky-space-2: 8px;
    --sky-space-3: 12px;
    --sky-space-4: 16px;
    --sky-space-5: 20px;
    --sky-space-6: 24px;
    --sky-space-7: 32px;
    --sky-space-8: 40px;

    /* ---------- 字体与排版 ---------- */
    --sky-font-sans: "Helvetica Neue", Helvetica, Arial, "PingFang SC",
      "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    --sky-font-size-xs: 12px;
    --sky-font-size-sm: 13px;
    --sky-font-size-base: 15px;
    --sky-font-size-lg: 17px;
    --sky-font-size-xl: 26px;
    --sky-leading: 1.65;

    /* ---------- 阴影与过渡 ---------- */
    --sky-shadow-xs: 0 1px 2px rgba(16, 24, 40, 0.05);
    --sky-shadow-sm: 0 2px 8px rgba(16, 24, 40, 0.06);
    --sky-shadow-md: 0 6px 18px rgba(16, 24, 40, 0.12);
    --sky-transition: 160ms cubic-bezier(0.2, 0, 0.13, 1);

    /* ---------- 布局基准 ---------- */
    --sky-content-width: 720px;
    --sky-control-height: 38px;
  }

  :global([theme="dark"]) {
    --sky-bg: #0f1216;
    --sky-surface: #171b21;
    --sky-surface-muted: #1f242c;
    --sky-border: #262c35;
    --sky-border-strong: #343c47;
    --sky-text: #e9edf2;
    --sky-text-muted: #a8b3c1;
    --sky-accent: #6a9efc;
    --sky-accent-hover: #76a6fc;
    --sky-accent-active: #5b88d9;
    --sky-accent-soft: #1f2837;
    --sky-on-accent: #ffffff;
    --sky-shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.4);
    --sky-shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.45);
    --sky-shadow-md: 0 8px 20px rgba(0, 0, 0, 0.55);
  }

  /* ---------- 按钮基类 ---------- */
  :global(.sky-btn) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sky-space-2);
    min-height: var(--sky-control-height);
    padding: 0 var(--sky-space-5);
    box-sizing: border-box;
    border: 1px solid transparent;
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-accent);
    color: var(--sky-on-accent);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color var(--sky-transition),
      border-color var(--sky-transition),
      color var(--sky-transition),
      box-shadow var(--sky-transition),
      transform var(--sky-transition),
      filter var(--sky-transition);
  }
  :global(a.sky-btn),
  :global(a.sky-btn:visited) {
    color: var(--sky-on-accent);
    text-decoration: none;
  }
  :global(.sky-btn:hover) {
    background-color: var(--sky-accent-hover);
    filter: brightness(0.98);
    transform: translateY(-1px);
    box-shadow: var(--sky-shadow-md);
  }
  :global(.sky-btn:active) {
    background-color: var(--sky-accent-active);
    transform: translateY(0);
    box-shadow: var(--sky-shadow-xs);
  }
  :global(.sky-btn:focus-visible) {
    outline: 2px solid var(--sky-accent);
    outline-offset: 2px;
  }
  :global(.sky-btn:disabled),
  :global(.sky-btn[disabled]) {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  /* 次要按钮：浅色底 + 细边框 */
  :global(.sky-btn--secondary) {
    background-color: var(--sky-surface);
    border-color: var(--sky-border-strong);
    color: var(--sky-text);
  }
  :global(a.sky-btn--secondary),
  :global(a.sky-btn--secondary:visited) {
    color: var(--sky-text);
  }
  :global(.sky-btn--secondary:hover) {
    background-color: var(--sky-surface-muted);
    border-color: var(--sky-border-strong);
  }
  :global(.sky-btn--secondary:active) {
    background-color: var(--sky-surface-muted);
    border-color: var(--sky-accent);
  }

  /* 幽灵按钮：无边框，用于弱操作 */
  :global(.sky-btn--ghost) {
    background-color: transparent;
    border-color: transparent;
    color: var(--sky-text-muted);
  }
  :global(a.sky-btn--ghost),
  :global(a.sky-btn--ghost:visited) {
    color: var(--sky-text-muted);
  }
  :global(.sky-btn--ghost:hover) {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
    box-shadow: var(--sky-shadow-xs);
  }
  :global(.sky-btn--ghost:active) {
    background-color: var(--sky-border);
    color: var(--sky-text);
  }

  /* 行内链接按钮：把正文里的文字链接做成按钮样式（不新增功能，仅换视觉） */
  :global(.sky-inline-btn),
  :global(.sky-inline-btn:visited) {
    display: inline-flex;
    align-items: center;
    padding: 1px 10px;
    margin: 0 2px;
    border: 1px solid var(--sky-border-strong);
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
    font-size: 0.94em;
    font-weight: 600;
    line-height: 1.5;
    text-decoration: none;
    vertical-align: baseline;
    transition:
      background-color var(--sky-transition),
      border-color var(--sky-transition),
      color var(--sky-transition),
      box-shadow var(--sky-transition),
      transform var(--sky-transition);
  }
  :global(.sky-inline-btn:hover) {
    background-color: var(--sky-surface);
    border-color: var(--sky-accent);
    color: var(--sky-accent);
    transform: translateY(-1px);
    box-shadow: var(--sky-shadow-xs);
  }
  :global(.sky-inline-btn:active) {
    background-color: var(--sky-accent-soft);
    transform: translateY(0);
    box-shadow: none;
  }
  :global(.sky-inline-btn:focus-visible) {
    outline: 2px solid var(--sky-accent);
    outline-offset: 2px;
  }

  /* ---------- 卡片基类 ---------- */
  :global(.sky-card) {
    background-color: var(--sky-surface);
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-lg);
    box-shadow: var(--sky-shadow-xs);
  }

  /* ---------- 表单控件基类 ---------- */
  :global(.sky-field) {
    min-height: var(--sky-control-height);
    padding: 0 var(--sky-space-3);
    box-sizing: border-box;
    border: 1px solid var(--sky-border-strong);
    border-radius: var(--sky-radius-sm);
    background-color: var(--sky-surface);
    color: var(--sky-text);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    transition:
      border-color var(--sky-transition),
      box-shadow var(--sky-transition);
  }
  :global(.sky-field:hover) {
    border-color: var(--sky-text-muted);
  }
  :global(.sky-field:focus) {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }

  /* ============================================================
     原生控件全量接管：彻底去掉浏览器默认外观
     （文本类 / 下拉 / 复选 / 单选 / 颜色 / 滑块 / 数字步进）
     ============================================================ */

  /* ---------- 文本类输入框 ---------- */
  :global(textarea),
  :global(input[type="text"]), :global(input[type="number"]), :global(input[type="password"]), :global(input[type="search"]), :global(input[type="url"]), :global(input[type="email"]), :global(input[type="tel"]) {
    min-height: var(--sky-control-height);
    padding: 0 var(--sky-space-3);
    box-sizing: border-box;
    border: 1px solid var(--sky-border-strong);
    border-radius: var(--sky-radius-sm);
    background-color: var(--sky-surface);
    color: var(--sky-text);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    line-height: 1.4;
    transition:
      border-color var(--sky-transition),
      box-shadow var(--sky-transition),
      background-color var(--sky-transition);
  }
  :global(textarea) {
    padding: var(--sky-space-3);
    line-height: 1.6;
    resize: vertical;
  }
  :global(textarea:hover),
  :global(input[type="text"]:hover), :global(input[type="number"]:hover), :global(input[type="password"]:hover), :global(input[type="search"]:hover), :global(input[type="url"]:hover), :global(input[type="email"]:hover), :global(input[type="tel"]:hover) {
    border-color: var(--sky-text-muted);
  }
  :global(textarea:focus),
  :global(input[type="text"]:focus), :global(input[type="number"]:focus), :global(input[type="password"]:focus), :global(input[type="search"]:focus), :global(input[type="url"]:focus), :global(input[type="email"]:focus), :global(input[type="tel"]:focus) {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  :global(textarea::placeholder),
  :global(input[type="text"]::placeholder), :global(input[type="number"]::placeholder), :global(input[type="password"]::placeholder), :global(input[type="search"]::placeholder), :global(input[type="url"]::placeholder), :global(input[type="email"]::placeholder), :global(input[type="tel"]::placeholder) {
    color: var(--sky-text-muted);
    opacity: 0.75;
  }
  :global(textarea:disabled),
  :global(input[type="text"]:disabled), :global(input[type="number"]:disabled), :global(input[type="password"]:disabled), :global(input[type="search"]:disabled), :global(input[type="url"]:disabled), :global(input[type="email"]:disabled), :global(input[type="tel"]:disabled) {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
    cursor: not-allowed;
  }

  /* 数字输入：干掉原生上下步进箭头 */
  :global(input[type="number"]) {
    -moz-appearance: textfield;
  }
  :global(input[type="number"]::-webkit-outer-spin-button),
  :global(input[type="number"]::-webkit-inner-spin-button) {
    -webkit-appearance: none;
    appearance: none;
    margin: 0;
  }

  /* ---------- 下拉框：隐藏原生箭头，自绘 ---------- */
  :global(select) {
    min-height: var(--sky-control-height);
    padding: 0 34px 0 var(--sky-space-3);
    box-sizing: border-box;
    -webkit-appearance: none;
    -moz-appearance: none;
    appearance: none;
    border: 1px solid var(--sky-border-strong);
    border-radius: var(--sky-radius-sm);
    background-color: var(--sky-surface);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' fill='none' stroke='%235d6878' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 11px center;
    background-size: 12px 8px;
    color: var(--sky-text);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    cursor: pointer;
    transition:
      border-color var(--sky-transition),
      box-shadow var(--sky-transition);
  }
  :global([theme="dark"] select) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' fill='none' stroke='%239aa3b0' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  }
  :global(select:hover) {
    border-color: var(--sky-text-muted);
  }
  :global(select:focus) {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  :global(select:disabled) {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
    cursor: not-allowed;
  }
  :global(select option) {
    background-color: var(--sky-surface);
    color: var(--sky-text);
  }

  /* ---------- 复选框 ---------- */
  :global(input[type="checkbox"]) {
    -webkit-appearance: none;
    appearance: none;
    flex: 0 0 auto;
    width: 18px;
    height: 18px;
    margin: 0 8px 0 0;
    box-sizing: border-box;
    border: 1.5px solid var(--sky-border-strong);
    border-radius: 5px;
    background-color: var(--sky-surface);
    background-repeat: no-repeat;
    background-position: center;
    background-size: 11px 9px;
    cursor: pointer;
    vertical-align: -3px;
    transition:
      background-color var(--sky-transition),
      border-color var(--sky-transition),
      box-shadow var(--sky-transition),
      transform 120ms ease;
  }
  :global(input[type="checkbox"]:hover) {
    border-color: var(--sky-accent);
  }
  :global(input[type="checkbox"]:checked) {
    border-color: var(--sky-accent);
    background-color: var(--sky-accent);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 12'%3E%3Cpath d='M1 6.2 4.7 10 13 1.6' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  }
  :global(input[type="checkbox"]:active) {
    transform: scale(0.92);
  }
  :global(input[type="checkbox"]:focus-visible) {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  :global(input[type="checkbox"]:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* ---------- 单选框 ---------- */
  :global(input[type="radio"]) {
    -webkit-appearance: none;
    appearance: none;
    flex: 0 0 auto;
    width: 18px;
    height: 18px;
    margin: 0 8px 0 0;
    box-sizing: border-box;
    border: 1.5px solid var(--sky-border-strong);
    border-radius: 50%;
    background-color: var(--sky-surface);
    cursor: pointer;
    vertical-align: -3px;
    transition:
      border-color var(--sky-transition),
      border-width 120ms ease,
      box-shadow var(--sky-transition),
      transform 120ms ease;
  }
  :global(input[type="radio"]:hover) {
    border-color: var(--sky-accent);
  }
  :global(input[type="radio"]:checked) {
    border: 5px solid var(--sky-accent);
    background-color: var(--sky-surface);
  }
  :global(input[type="radio"]:active) {
    transform: scale(0.92);
  }
  :global(input[type="radio"]:focus-visible) {
    outline: none;
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  :global(input[type="radio"]:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* ---------- 颜色选择器 ---------- */
  :global(input[type="color"]) {
    -webkit-appearance: none;
    appearance: none;
    width: 46px;
    height: 28px;
    padding: 0;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid var(--sky-border-strong);
    border-radius: var(--sky-radius-sm);
    background-color: transparent;
    cursor: pointer;
    vertical-align: middle;
    transition:
      border-color var(--sky-transition),
      box-shadow var(--sky-transition),
      transform 120ms ease;
  }
  :global(input[type="color"]::-webkit-color-swatch-wrapper) {
    padding: 2px;
  }
  :global(input[type="color"]::-webkit-color-swatch) {
    border: none;
    border-radius: 4px;
  }
  :global(input[type="color"]::-moz-color-swatch) {
    border: none;
    border-radius: 4px;
  }
  :global(input[type="color"]:hover) {
    border-color: var(--sky-accent);
  }
  :global(input[type="color"]:active) {
    transform: scale(0.96);
  }
  :global(input[type="color"]:focus-visible) {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }

  /* ---------- 滑动条 ---------- */
  :global(input[type="range"]) {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 6px;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-border-strong);
    cursor: pointer;
    vertical-align: middle;
  }
  :global(input[type="range"]::-webkit-slider-thumb) {
    -webkit-appearance: none;
    appearance: none;
    width: 16px;
    height: 16px;
    border: 2px solid var(--sky-surface);
    border-radius: 50%;
    background-color: var(--sky-accent);
    box-shadow: var(--sky-shadow-xs);
    transition: transform 120ms ease;
  }
  :global(input[type="range"]:active::-webkit-slider-thumb) {
    transform: scale(1.12);
  }
  :global(input[type="range"]::-moz-range-thumb) {
    width: 14px;
    height: 14px;
    border: 2px solid var(--sky-surface);
    border-radius: 50%;
    background-color: var(--sky-accent);
  }
  :global(input[type="range"]:focus-visible) {
    outline: 2px solid var(--sky-accent);
    outline-offset: 3px;
  }

  /* ---------- 链接：去掉浏览器默认蓝紫下划线 ---------- */
  :global(a) {
    color: var(--sky-accent);
    text-decoration: none;
    text-underline-offset: 2px;
    transition: color var(--sky-transition);
  }
  :global(a:hover) {
    color: var(--sky-accent-hover);
    text-decoration: underline;
  }
  :global(a:focus-visible) {
    outline: 2px solid var(--sky-accent);
    outline-offset: 2px;
    border-radius: 2px;
  }

  /* ---------- 滚动条：替换浏览器默认灰白滚动条 ---------- */
  :global(*) {
    scrollbar-width: thin;
    scrollbar-color: var(--sky-border-strong) transparent;
  }
  :global(::-webkit-scrollbar) {
    width: 10px;
    height: 10px;
  }
  :global(::-webkit-scrollbar-track) {
    background-color: transparent;
  }
  :global(::-webkit-scrollbar-thumb) {
    border: 2px solid transparent;
    border-radius: var(--sky-radius-pill);
    background-clip: padding-box;
    background-color: var(--sky-border-strong);
    transition: background-color var(--sky-transition);
  }
  :global(::-webkit-scrollbar-thumb:hover) {
    background-color: var(--sky-text-muted);
  }
  :global(::-webkit-scrollbar-corner) {
    background-color: transparent;
  }

  /* ---------- 选区与焦点 ---------- */
  :global(::selection) {
    background-color: var(--sky-accent-soft);
    color: var(--sky-text);
  }
</style>
