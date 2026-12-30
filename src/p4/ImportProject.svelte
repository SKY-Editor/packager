<script>
  import {createEventDispatcher, onDestroy, onMount} from 'svelte';
  import {fade} from 'svelte/transition';
  import {_} from '../locales/';

  // receiving: 正在等待 SKYEditor 传入作品数据
  // processing: 已收到作品文件，正在解析/整理项目
  // success: 项目已成功载入，展示打勾动画后自动进入打包设置
  export let phase = 'receiving';

  const dispatch = createEventDispatcher();

  $: isSuccess = phase === 'success';
  $: titleId = isSuccess ? 'import-success-title' : 'import-loading-title';

  const cancel = () => {
    if (isSuccess) {
      return;
    }
    dispatch('cancel');
  };

  // 导入遮罩显示期间锁定背景滚动，避免窄窗下底部页面出现滚动条并跟随滚轮移动。
  onMount(() => {
    document.body.setAttribute('p4-import-visible', '');
  });
  onDestroy(() => {
    document.body.removeAttribute('p4-import-visible');
  });

  const onKeyDown = (event) => {
    if (event.key === 'Escape' && !isSuccess) {
      event.preventDefault();
      cancel();
    }
  };
</script>

<style>
  :global([p4-import-visible]) {
    overflow: hidden;
  }
  .outer {
    --import-ease: cubic-bezier(0.22, 1, 0.36, 1);
    position: fixed;
    inset: 0;
    z-index: 90;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--sky-space-4);
    box-sizing: border-box;
    background-color: rgba(15, 18, 22, 0.48);
    color: var(--sky-text);
    user-select: none;
  }
  :global([theme="dark"]) .outer {
    background-color: rgba(0, 0, 0, 0.64);
  }
  .import-card {
    width: 100%;
    max-width: 420px;
    padding: 28px 28px 24px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-xl);
    background-color: var(--sky-surface);
    color: var(--sky-text);
    box-shadow: var(--sky-shadow-md);
    animation: import-card-in 560ms var(--import-ease) both;
  }
  :global([theme="dark"]) .import-card {
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .state-grid {
    width: 100%;
    display: grid;
  }
  .state {
    grid-area: 1 / 1;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    transition:
      opacity 320ms ease,
      transform 380ms var(--import-ease),
      visibility 0s linear 0s;
  }
  .state-loading {
    opacity: 1;
    transform: translateY(0) scale(1);
    visibility: visible;
  }
  .state-success {
    justify-content: center;
    opacity: 0;
    transform: translateY(10px) scale(0.985);
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 360ms ease 140ms,
      transform 460ms var(--import-ease) 120ms,
      visibility 0s linear 360ms;
  }
  .import-card.is-success .state-loading {
    opacity: 0;
    transform: translateY(-10px) scale(0.985);
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 280ms ease,
      transform 340ms var(--import-ease),
      visibility 0s linear 280ms;
  }
  .import-card.is-success .state-success {
    opacity: 1;
    transform: translateY(0) scale(1);
    visibility: visible;
    pointer-events: auto;
    transition:
      opacity 360ms ease 140ms,
      transform 460ms var(--import-ease) 120ms,
      visibility 0s linear 0s;
  }

  .visual {
    position: relative;
    width: 76px;
    height: 76px;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 18px;
    color: var(--sky-accent);
  }

  /* ---------- 载入态：长周期缓慢旋转 + 呼吸光晕 + 不定进度条 ---------- */
  .loader-halo {
    position: absolute;
    inset: 4px;
    border-radius: 50%;
    background-color: var(--sky-accent-soft);
    animation: import-halo 3.2s ease-in-out infinite;
  }
  .loader-ring {
    position: absolute;
    inset: 0;
    color: var(--sky-accent);
    animation: import-spin 2.8s linear infinite;
  }
  .loader-ring .track {
    stroke: var(--sky-border-strong);
  }
  .loader-glyph {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--sky-accent);
    animation: import-float 3.2s ease-in-out infinite;
  }
  .title {
    margin: 0;
    color: var(--sky-text);
    font-size: 17px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: 0.01em;
  }
  .description {
    margin: 8px 0 0;
    max-width: 306px;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    line-height: 1.65;
  }
  .progress-track {
    position: relative;
    width: min(280px, 100%);
    height: 5px;
    margin-top: 22px;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-border);
    overflow: hidden;
  }
  .progress-bar {
    position: absolute;
    top: 0;
    left: 0;
    width: 36%;
    height: 100%;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-accent);
    animation: import-sweep 2.4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  }
  .cancel-btn {
    margin-top: 22px;
    min-width: 108px;
    padding: 0 20px;
  }

  /* ---------- 成功态：圆环描绘 + 打勾 + 扩散波纹 ---------- */
  .success-ripple {
    position: absolute;
    inset: 2px;
    border: 1.5px solid var(--sky-accent);
    border-radius: 50%;
    opacity: 0;
  }
  .success-halo {
    position: absolute;
    inset: 8px;
    border-radius: 50%;
    background-color: var(--sky-accent-soft);
    opacity: 0;
    transform: scale(0.55);
  }
  .success-ring {
    position: absolute;
    inset: 0;
    color: var(--sky-accent);
  }
  .success-ring circle {
    stroke-dasharray: 100;
    stroke-dashoffset: 100;
    opacity: 0;
  }
  .success-check {
    position: relative;
    z-index: 1;
    color: var(--sky-accent);
    opacity: 0;
    transform: scale(0.86);
  }
  .success-check path {
    stroke-dasharray: 100;
    stroke-dashoffset: 100;
  }
  .import-card.is-success .success-halo {
    animation: import-success-pop 560ms cubic-bezier(0.34, 1.56, 0.64, 1) 180ms both;
  }
  .import-card.is-success .success-ring circle {
    animation: import-ring-draw 650ms var(--import-ease) 200ms both;
  }
  .import-card.is-success .success-check {
    animation: import-check-pop 600ms cubic-bezier(0.34, 1.56, 0.64, 1) 460ms both;
  }
  .import-card.is-success .success-check path {
    animation: import-check-draw 480ms var(--import-ease) 520ms both;
  }
  .import-card.is-success .success-ripple {
    animation: import-success-ripple 1000ms var(--import-ease) 560ms both;
  }

  @keyframes import-card-in {
    0% {
      opacity: 0;
      transform: translateY(18px) scale(0.965);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
  @keyframes import-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes import-halo {
    0%,
    100% {
      opacity: 0.62;
      transform: scale(0.9);
    }
    50% {
      opacity: 1;
      transform: scale(1.05);
    }
  }
  @keyframes import-float {
    0%,
    100% {
      transform: translateY(1.5px);
    }
    50% {
      transform: translateY(-1.5px);
    }
  }
  @keyframes import-sweep {
    0% {
      transform: translateX(-110%);
    }
    100% {
      transform: translateX(280%);
    }
  }
  @keyframes import-success-pop {
    0% {
      opacity: 0;
      transform: scale(0.55);
    }
    60% {
      opacity: 1;
      transform: scale(1.06);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }
  @keyframes import-ring-draw {
    0% {
      stroke-dashoffset: 100;
      opacity: 0;
    }
    12% {
      opacity: 1;
    }
    100% {
      stroke-dashoffset: 0;
      opacity: 1;
    }
  }
  @keyframes import-check-pop {
    0% {
      opacity: 0;
      transform: scale(0.86);
    }
    55% {
      opacity: 1;
      transform: scale(1.06);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }
  @keyframes import-check-draw {
    0% {
      stroke-dashoffset: 100;
    }
    100% {
      stroke-dashoffset: 0;
    }
  }
  @keyframes import-success-ripple {
    0% {
      opacity: 0;
      transform: scale(0.82);
    }
    18% {
      opacity: 0.45;
    }
    100% {
      opacity: 0;
      transform: scale(1.22);
    }
  }

  @media (max-width: 480px) {
    .import-card {
      padding: 24px 20px 20px;
    }
    .description {
      max-width: 100%;
    }
  }
</style>

<svelte:window on:keydown={onKeyDown} />

<div class="outer" in:fade={{duration: 260}} out:fade={{duration: 340}}>
  <div
    class="import-card"
    class:is-success={isSuccess}
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    aria-busy={isSuccess ? 'false' : 'true'}
  >
    {#if isSuccess}
      <span class="sr-only" role="status" aria-live="assertive">
        {$_('import.successTitle')}，{$_('import.successDescription')}
      </span>
    {/if}

    <div class="state-grid">
      <div class="state state-loading" aria-hidden={isSuccess ? 'true' : undefined}>
        <div class="visual loader">
          <span class="loader-halo" aria-hidden="true"></span>
          <svg class="loader-ring" viewBox="0 0 76 76" width="76" height="76" fill="none" aria-hidden="true">
            <circle class="track" cx="38" cy="38" r="34" stroke-width="2.5" />
            <path d="M38 4a34 34 0 0 1 34 34" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
          </svg>
          <span class="loader-glyph" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5" />
              <path d="M12 11v5" />
              <path d="M9.5 13.5L12 16l2.5-2.5" />
            </svg>
          </span>
        </div>
        <h2 id="import-loading-title" class="title">{$_('import.title')}</h2>
        <p class="description">{$_('import.description')}</p>
        <div class="progress-track" role="progressbar" aria-label={$_('import.title')}>
          <span class="progress-bar"></span>
        </div>
        <button type="button" class="sky-btn sky-btn--secondary cancel-btn" on:click={cancel}>
          {$_('import.cancel')}
        </button>
      </div>

      <div class="state state-success" aria-hidden={isSuccess ? undefined : 'true'}>
        <div class="visual success">
          <span class="success-ripple" aria-hidden="true"></span>
          <span class="success-halo" aria-hidden="true"></span>
          <svg class="success-ring" viewBox="0 0 76 76" width="76" height="76" fill="none" aria-hidden="true">
            <circle cx="38" cy="38" r="34" pathLength="100" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" transform="rotate(-90 38 38)" />
          </svg>
          <svg class="success-check" viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
            <path d="M7.5 16.5l5.5 5.5 11.5-11.5" pathLength="100" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <h2 id="import-success-title" class="title">{$_('import.successTitle')}</h2>
        <p class="description">{$_('import.successDescription')}</p>
      </div>
    </div>
  </div>
</div>