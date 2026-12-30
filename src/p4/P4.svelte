<script>
  import {_} from '../locales/';
  import ComplexMessage from './ComplexMessage.svelte';
  import Section from './Section.svelte';
  import SelectProject from './SelectProject.svelte';
  import Progress from './Progress.svelte';
  import Modals from './Modals.svelte';
  import News from './News.svelte';
  import SiteFooter from './SiteFooter.svelte';
  import Unpackager from './Unpackager.svelte';
  import ImportingProject from './ImportProject.svelte';
  import DesignTokens from './design-tokens.svelte';
  import {progress, theme, error} from './stores';
  import {isSupported, isSafari, isStandalone, version} from './environment';
  import {
    APP_NAME,
    FEEDBACK_PRIMARY,
    FEEDBACK_SECONDARY,
    WEBSITE
  } from '../packager/brand';

  let projectData;

  // 外部导入遮罩渲染在 P4 根节点：作品载入成功后 packStep 会立即切到“性能”，
  // 如果遮罩还放在项目面板里会被 hidden 一起隐藏，打勾动画就无法展示。
  let selectProjectComponent;
  let externalImport = {visible: false, phase: 'receiving'};
  const handleImportState = (event) => {
    externalImport = event.detail;
  };
  const handleImportCancel = () => {
    if (selectProjectComponent && typeof selectProjectComponent.cancelExternalImport === 'function') {
      selectProjectComponent.cancelExternalImport();
    }
  };

  let tab = 'pack';
  let packStep = 'project';
  let packTarget = 'html';
  let previousProjectData = null;

  // 新作品载入后自动进入第一个设置分页；作品被清空时回到选择作品分页。
  $: if (projectData !== previousProjectData) {
    const hadProject = !!previousProjectData;
    const hasProject = !!projectData;
    previousProjectData = projectData;
    if (hasProject && !hadProject) {
      packStep = 'runtime';
    } else if (!hasProject && hadProject) {
      packStep = 'project';
    }
  }

  $: hasCloudVariables = !!(
    projectData &&
    projectData.project &&
    projectData.project.analysis &&
    projectData.project.analysis.stageVariables.some(i => i.isCloud)
  );
  $: usesSteamworks = !!(
    projectData &&
    projectData.project &&
    projectData.project.analysis &&
    projectData.project.analysis.usesSteamworks
  );
  $: needsPlatformStep = packTarget !== 'html' && !packTarget.startsWith('zip');

  // 分页按实际配置流程排列；只展示当前作品或输出目标需要的设置页。
  $: packSteps = [
    {id: 'project', labelKey: 'packSteps.project'},
    {id: 'runtime', labelKey: 'packSteps.runtime'},
    {id: 'startup', labelKey: 'packSteps.startup'},
    {id: 'player', labelKey: 'packSteps.player'},
    {id: 'controls', labelKey: 'packSteps.controls'},
    {id: 'appearance', labelKey: 'packSteps.appearance'},
    {id: 'interaction', labelKey: 'packSteps.interaction'},
    ...(hasCloudVariables ? [{id: 'cloud', labelKey: 'packSteps.cloud'}] : []),
    {id: 'advanced', labelKey: 'packSteps.advanced'},
    {id: 'custom', labelKey: 'packSteps.custom'},
    {id: 'target', labelKey: 'packSteps.target'},
    ...(needsPlatformStep ? [{id: 'platform', labelKey: 'packSteps.platform'}] : []),
    ...(usesSteamworks ? [{id: 'steamworks', labelKey: 'packSteps.steamworks'}] : []),
    {id: 'package', labelKey: 'packSteps.package'}
  ];

  $: activeStepIndex = packSteps.findIndex(step => step.id === packStep);
  $: previousStep = activeStepIndex > 0 ? packSteps[activeStepIndex - 1] : null;
  $: nextStep = activeStepIndex >= 0 && activeStepIndex < packSteps.length - 1
    ? packSteps[activeStepIndex + 1]
    : null;

  const handleTargetChange = (event) => {
    const target = event.detail;
    packTarget = target;
    // 目标平台切换后，应用设置页可能不再存在，此时回到输出目标页。
    if (packStep === 'platform' && (target === 'html' || target.startsWith('zip'))) {
      packStep = 'target';
    }
  };

  const canVisitStep = (step) => step.id === 'project' || !!projectData;
  const goToStep = (step) => {
    if (step && canVisitStep(step)) {
      packStep = step.id;
    }
  };
  const goPrevious = () => goToStep(previousStep);
  const goNext = () => goToStep(nextStep);

  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
  let systemTheme = darkMedia.matches ? 'dark' : 'light';
  if (darkMedia.addEventListener) {
    darkMedia.addEventListener('change', () => {
      systemTheme = darkMedia.matches ? 'dark' : 'light';
    });
  }
  $: document.documentElement.setAttribute('theme', $theme === 'system' ? systemTheme : $theme);

  let modalVisible = false;

  const defaultTitle = document.title;
  let title = '';
  $: document.title = projectData && title ? `${title} - ${APP_NAME}` : defaultTitle;

  const getPackagerOptionsComponent = () => import(
    /* webpackChunkName: "packager-options-ui" */
    './PackagerOptions.svelte'
  ).catch((err) => {
    $error = err;
  });

  // We know for sure we will need this component very soon, so start loading it immediately.
  getPackagerOptionsComponent();
</script>

<style>
  /* 全局视觉基线：配色、圆角、间距、按钮基类统一由 design-tokens.svelte 提供 */
  :root {
    font-family: var(--sky-font-sans);
    font-size: var(--sky-font-size-base);
    line-height: var(--sky-leading);
    background: var(--sky-bg);
    color: var(--sky-text);
  }
  :global([theme="dark"]) {
    background: var(--sky-bg);
    color: var(--sky-text);
    color-scheme: dark;
  }
  :global(a) {
    color: var(--sky-accent);
    text-decoration: none;
    transition: color var(--sky-transition), opacity var(--sky-transition);
  }
  :global(a:hover) {
    text-decoration: underline;
  }
  :global([theme="dark"] a) {
    color: var(--sky-accent);
  }
  :global(a:active) {
    color: var(--sky-accent-active);
  }
  /* 原生表单控件外观统一在 design-tokens.svelte 中接管 */
  :global(p) {
    margin: 10px 0;
  }
  :global(h1),
  :global(h2),
  :global(h3) {
    margin: 12px 0;
  }
  :global(h1) {
    font-size: var(--sky-font-size-xl);
    line-height: 1.3;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  :global(h2) {
    font-size: var(--sky-font-size-lg);
    font-weight: 600;
  }
  :global(summary) {
    cursor: pointer;
  }
  :global(input) {
    font-size: 0.8em;
  }

  main {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  /* ---------- 品牌标识：顶部轻量文字，不占用导航条 ---------- */
  .app-brand {
    position: absolute;
    top: 24px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 4;
    display: flex;
    align-items: baseline;
    gap: var(--sky-space-2);
    width: min(calc(100vw - 48px), 1008px);
    min-width: 0;
    pointer-events: none;
  }
  .app-brand-name {
    font-size: var(--sky-font-size-sm);
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--sky-text);
    white-space: nowrap;
  }
  .app-brand-sub {
    font-size: var(--sky-font-size-xs);
    font-weight: 500;
    color: var(--sky-text-muted);
    white-space: nowrap;
  }

  /* ---------- 分页工作区：左侧步骤导航 + 右侧当前分页 ---------- */
  .pack-workspace {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
    gap: var(--sky-space-3);
    align-items: stretch;
    width: 100%;
    height: calc(100vh - 16px);
    max-width: 1040px;
    margin: 0 auto;
    padding: 52px var(--sky-space-4) 68px;
    box-sizing: border-box;
  }
  .unpack-main {
    align-items: center;
    justify-content: center;
    width: 100%;
    height: calc(100vh - 16px);
    padding: 52px var(--sky-space-4) 64px;
    box-sizing: border-box;
    overflow: hidden;
  }
  .pack-nav {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    padding: 10px 10px 8px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-lg);
    background-color: var(--sky-surface);
    box-shadow: var(--sky-shadow-xs);
  }
  .pack-nav-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .pack-nav-footer {
    flex: 0 0 auto;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--sky-border);
  }
  .pack-stage {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }
  .pack-stage > .pack-panel {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    box-sizing: border-box;
  }
  .pack-panel :global(.pack-page-panel:not([hidden])) {
    height: 100%;
  }
  .pack-nav-title {
    margin: 0 0 6px;
    padding: 0 var(--sky-space-2);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .pack-steps {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .step-item {
    display: flex;
    align-items: center;
    gap: var(--sky-space-2);
    width: 100%;
    min-height: 32px;
    padding: 4px var(--sky-space-2);
    box-sizing: border-box;
    border: 1px solid transparent;
    border-radius: var(--sky-radius-md);
    background-color: transparent;
    color: var(--sky-text-muted);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    font-weight: 500;
    line-height: 1.35;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--sky-transition),
      border-color var(--sky-transition),
      color var(--sky-transition);
  }
  .step-item:hover:not(:disabled):not(.active) {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
  }
  .step-item:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: 1px;
  }
  .step-item.active {
    border-color: var(--sky-accent);
    background-color: var(--sky-accent-soft);
    color: var(--sky-text);
    font-weight: 600;
  }
  .step-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .step-index {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex: 0 0 auto;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: 50%;
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }
  .step-item.active .step-index {
    border-color: var(--sky-accent);
    background-color: var(--sky-accent);
    color: var(--sky-on-accent);
  }
  .step-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pack-stage {
    min-width: 0;
  }
  .pack-panel[hidden] {
    display: none;
  }

  /* ---------- 选择作品分页：主操作 + 侧栏说明 ---------- */
  .project-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
    gap: 12px;
    height: 100%;
    align-items: stretch;
  }
  .project-main,
  .project-aside {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }
  .project-main > :global(div) {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .project-main :global(.card),
  .project-aside :global(.card) {
    max-width: none;
    margin: 0;
    padding: 18px 20px;
    box-sizing: border-box;
  }
  .project-main :global(.card) {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .project-main :global(.card.caption) {
    display: none;
  }
  .project-main :global(.actions) {
    margin-top: auto;
    padding-top: 12px;
  }
  .project-main :global(.options) {
    margin-bottom: 4px;
  }
  .project-main :global(.unshared-help) {
    margin-top: 10px;
  }
  .project-aside {
    gap: 12px;
  }
  .project-aside :global(.card:first-child) {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .project-main :global(.option) {
    min-height: 44px;
    padding-top: 6px;
    padding-bottom: 6px;
  }
  .project-aside .hero-title {
    margin: 0 0 var(--sky-space-1);
    font-size: 20px;
  }
  .project-aside .version {
    margin-bottom: var(--sky-space-2);
  }
  .project-aside .hero-desc {
    margin: 6px 0;
    font-size: var(--sky-font-size-sm);
    line-height: 1.5;
  }
  .project-aside .disclaimer {
    margin-top: var(--sky-space-2);
    padding-top: var(--sky-space-2);
    line-height: 1.5;
  }
  .project-aside :global(.badge-row) {
    margin-bottom: var(--sky-space-1);
  }
  .project-aside :global(.news-text) {
    line-height: 1.5;
  }

  /* ---------- 底部悬浮胶囊 Tab 栏与翻页操作 ---------- */
  .bottom-dock {
    position: fixed;
    left: 50%;
    bottom: 14px;
    transform: translateX(-50%);
    z-index: 20;
    width: min(calc(100vw - 48px), 1008px);
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: var(--sky-space-3);
    pointer-events: none;
  }
  .dock-side {
    display: flex;
    align-items: center;
    min-width: 0;
    pointer-events: auto;
  }
  .dock-side-left {
    justify-content: flex-start;
  }
  .dock-side-right {
    justify-content: flex-end;
  }
  .dock-hint {
    padding: 0 10px;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    line-height: 1.4;
    white-space: nowrap;
  }
  .dock-btn {
    min-height: 42px;
    padding: 0 var(--sky-space-5);
    border-radius: var(--sky-radius-pill);
    box-shadow: var(--sky-shadow-md);
  }
  .tab-capsule {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-surface);
    box-shadow: var(--sky-shadow-md);
    pointer-events: auto;
  }
  .tab-capsule-item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 78px;
    height: 34px;
    padding: 0 18px;
    box-sizing: border-box;
    border: none;
    border-radius: var(--sky-radius-pill);
    background-color: transparent;
    color: var(--sky-text-muted);
    font-family: inherit;
    font-size: var(--sky-font-size-sm);
    font-weight: 600;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color var(--sky-transition),
      color var(--sky-transition),
      transform 120ms ease;
  }
  .tab-capsule-item:hover {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
  }
  .tab-capsule-item:active {
    transform: scale(0.97);
  }
  .tab-capsule-item.active {
    background-color: var(--sky-accent);
    color: var(--sky-on-accent);
  }
  .tab-capsule-item.active:hover {
    background-color: var(--sky-accent-hover);
    color: var(--sky-on-accent);
  }
  .tab-capsule-item:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: 2px;
  }
  .wizard-next-label {
    font-weight: 500;
    opacity: 0.85;
  }

  /* ---------- 首屏介绍区（旧版布局保留样式，供窄窗口或独立页面参考） ---------- */
  .hero {
    display: flex;
    flex-direction: column;
    gap: var(--sky-space-1);
  }
  .hero-title {
    margin: var(--sky-space-1) 0 var(--sky-space-2);
  }
  .hero-desc {
    margin: var(--sky-space-2) 0;
    color: var(--sky-text);
  }
  .version {
    margin: 0 0 var(--sky-space-3);
    font-size: var(--sky-font-size-xs);
    color: var(--sky-text-muted);
  }
  .version a {
    color: inherit;
    text-decoration: underline;
  }
  .disclaimer {
    margin: var(--sky-space-4) 0 0;
    padding-top: var(--sky-space-3);
    border-top: 1px solid var(--sky-border);
    font-size: var(--sky-font-size-xs);
    line-height: 1.6;
    color: var(--sky-text-muted);
  }

  @media (max-width: 820px) {
    .app-brand {
      width: calc(100vw - 48px);
    }
    .pack-workspace {
      height: auto;
      min-height: calc(100vh - 16px);
      padding: 52px var(--sky-space-4) 96px;
      grid-template-columns: minmax(0, 1fr);
    }
    .pack-nav {
      height: auto;
      max-height: none;
    }
    .pack-nav-scroll {
      overflow: visible;
    }
    .pack-stage {
      min-height: 420px;
    }
    .pack-steps {
      flex-direction: row;
      flex-wrap: wrap;
    }
    .pack-steps li {
      flex: 0 0 auto;
    }
    .step-item {
      width: auto;
    }
    .project-layout {
      height: auto;
      grid-template-columns: minmax(0, 1fr);
    }
    .project-main,
    .project-aside {
      height: auto;
    }
    .bottom-dock {
      bottom: 10px;
      width: calc(100vw - 32px);
      gap: var(--sky-space-2);
    }
    .tab-capsule-item {
      min-width: 64px;
      padding: 0 14px;
    }
    .dock-btn {
      padding: 0 var(--sky-space-4);
    }
  }
  @media (max-width: 600px) {
    .wizard-next-label {
      display: none;
    }
  }
</style>

<DesignTokens />
<Modals bind:modalVisible={modalVisible} />

<div class="app-brand">
  <span class="app-brand-name">SKYEditor</span>
  <span class="app-brand-sub">Packager &amp; Unpackager</span>
</div>

{#if tab === 'pack'}
<main aria-hidden={modalVisible} class:is-not-safari={!isSafari}>
  {#if isSupported}
    <div class="pack-workspace">
      <aside class="pack-nav" aria-label={$_('packSteps.navigation')}>
        <div class="pack-nav-scroll">
          <div class="pack-nav-title">{$_('packSteps.flowTitle')}</div>
          <ol class="pack-steps">
            {#each packSteps as step, index (step.id)}
              <li>
                <button
                  type="button"
                  class="step-item"
                  class:active={packStep === step.id}
                  disabled={step.id !== 'project' && !projectData}
                  aria-current={packStep === step.id ? 'step' : undefined}
                  on:click={() => goToStep(step)}
                >
                  <span class="step-index">{index + 1}</span>
                  <span class="step-label">{$_(step.labelKey)}</span>
                </button>
              </li>
            {/each}
          </ol>
        </div>
        <div class="pack-nav-footer">
          <SiteFooter />
        </div>
      </aside>

      <div class="pack-stage">
        <div class="pack-panel" hidden={packStep !== 'project'}>
          <div class="project-layout">
            <div class="project-main">
              <SelectProject
                bind:this={selectProjectComponent}
                bind:projectData
                on:importstate={handleImportState}
              />
            </div>
            <aside class="project-aside" aria-label={$_('packSteps.about')}>
              <Section>
                <div class="hero">
                  <h1 class="hero-title">{APP_NAME}</h1>
                  {#if version}
                    <p class="version">
                      {version}
                      {#if isStandalone}
                        - <a href={WEBSITE}>{WEBSITE}</a>
                      {/if}
                    </p>
                  {/if}
                  <p class="hero-desc">{$_('p4.description1')}</p>
                  <p class="hero-desc">
                    <ComplexMessage
                      linkClass="sky-inline-btn"
                      message={$_('p4.description2')}
                      values={{
                        embedding: {
                          text: $_('p4.description2-embedding'),
                          href: 'https://docs.turbowarp.org/embedding'
                        }
                      }}
                    />
                  </p>
                  <p class="hero-desc">
                    <ComplexMessage
                      linkClass="sky-inline-btn"
                      message={$_('p4.description3')}
                      values={{
                        // These placeholders are named this way for legacy reasons.
                        onScratch: {
                          text: $_('p4.description3-on').replace('{brand}', FEEDBACK_PRIMARY.name),
                          href: FEEDBACK_PRIMARY.link
                        },
                        onGitHub: {
                          text: $_('p4.description3-on').replace('{brand}', FEEDBACK_SECONDARY.name),
                          href: FEEDBACK_SECONDARY.link
                        }
                      }}
                    />
                  </p>
                  <p class="disclaimer">
                    {$_('p4.disclaimer')}
                  </p>
                </div>
              </Section>
              {#if !isStandalone}
                <News />
              {/if}
            </aside>
          </div>
        </div>

        {#if projectData}
          {#await getPackagerOptionsComponent()}
            {#if packStep !== 'project'}
              <Section center>
                <Progress text={$_('p4.importingInterface')} />
              </Section>
            {/if}
          {:then { default: PackagerOptions }}
            <div class="pack-panel" hidden={packStep === 'project'}>
              <PackagerOptions
                {projectData}
                activePage={packStep}
                bind:title
                on:targetchange={handleTargetChange}
              />
            </div>
          {:catch}
            <Section center>
              <p>
                {$_('p4.unknownImportError')}
              </p>
            </Section>
          {/await}
        {/if}

        {#if $progress.visible}
          <Section center>
            <Progress progress={$progress.progress} text={$progress.text} />
          </Section>
        {/if}
      </div>
    </div>
  {:else}
    <Section>
      <h2>{$_('p4.browserNotSupported')}</h2>
      <p>{$_('p4.browserNotSupportedDescription')}</p>
    </Section>
  {/if}

  </main>
{/if}

{#if tab === 'unpack'}
<main class="is-not-safari unpack-main" class:is-not-safari={!isSafari}>
  <Unpackager />
</main>
{/if}

<div class="bottom-dock" class:is-unpack={tab === 'unpack'}>
  <div class="dock-side dock-side-left">
    {#if tab === 'pack' && isSupported}
      {#if previousStep}
        <button type="button" class="sky-btn sky-btn--secondary dock-btn" on:click={goPrevious}>
          <span aria-hidden="true">←</span>
          {$_('packSteps.prev')}
        </button>
      {:else if packStep === 'project' && !projectData}
        <span class="dock-hint">{$_('select.loadToContinue')}</span>
      {/if}
    {/if}
  </div>

  <div class="tab-capsule" role="tablist" aria-label={$_('packSteps.tabBar')}>
    <button
      type="button"
      role="tab"
      aria-selected={tab === 'pack'}
      class="tab-capsule-item"
      class:active={tab === 'pack'}
      on:click={() => tab = 'pack'}
    >
      {$_('unpackager.tabPack')}
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={tab === 'unpack'}
      class="tab-capsule-item"
      class:active={tab === 'unpack'}
      on:click={() => tab = 'unpack'}
    >
      {$_('unpackager.tabUnpack')}
    </button>
  </div>

  <div class="dock-side dock-side-right">
    {#if tab === 'pack' && isSupported && nextStep}
      <button
        type="button"
        class="sky-btn dock-btn"
        disabled={!projectData && nextStep.id !== 'project'}
        on:click={goNext}
      >
        {$_('packSteps.next')}
        <span class="wizard-next-label">{$_(nextStep.labelKey)}</span>
        <span aria-hidden="true">→</span>
      </button>
    {/if}
  </div>
</div>

{#if externalImport.visible}
  <ImportingProject phase={externalImport.phase} on:cancel={handleImportCancel} />
{/if}