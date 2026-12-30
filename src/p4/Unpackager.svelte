<script>
  import {fade, fly} from 'svelte/transition';
  import {cubicOut} from 'svelte/easing';
  import unpackage from '../packager/unpackager.js';
  import Section from './Section.svelte';
  import {_} from '../locales/';

  const MANUAL_REQUEST_URL = 'https://github.com/TurboWarp/unpackager/issues/new?template=unpackage-request.yml';
  const SOURCE_CODE_URL = 'https://github.com/TurboWarp/unpackager';
  const TURBOWARP_PACKAGER_URL = 'https://packager.turbowarp.org/';
  const FORKPHORUS_PACKAGER_URL = 'https://forkphorus.github.io/packager/';
  const HTMLIFIER_URL = 'https://sheeptester.github.io/htmlifier/';

  let results = [];
  let dragging = false;
  let passwordRequest = null;
  let passwordValue = '';
  let fileInputElement = null;
  let drawerOpen = false;
  let moreButtonElement = null;

  const openDrawer = () => {
    drawerOpen = true;
  };

  const closeDrawer = () => {
    drawerOpen = false;
    if (moreButtonElement) {
      moreButtonElement.focus({preventScroll: true});
    }
  };

  const onWindowKeydown = (event) => {
    if (event.key === 'Escape' && drawerOpen) {
      event.preventDefault();
      closeDrawer();
    }
  };

  const openFileDialog = () => {
    if (fileInputElement) {
      fileInputElement.click();
    }
  };

  const onZoneKeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openFileDialog();
    }
  };

  const askPassword = (wrongPassword, fileName) => new Promise((resolve) => {
    passwordValue = '';
    passwordRequest = {wrongPassword, fileName, resolve};
  });

  const submitPassword = () => {
    const req = passwordRequest;
    if (!req) {
      return;
    }
    passwordRequest = null;
    if (passwordValue) {
      req.resolve(passwordValue);
    } else {
      passwordRequest = req;
    }
  };

  const cancelPassword = () => {
    const req = passwordRequest;
    passwordRequest = null;
    if (req) {
      req.resolve(null);
    }
  };

  const processFile = async (file) => {
    const attempt = async (password) => {
      try {
        const unpackaged = await unpackage(file, password ? {password} : {});
        const type = unpackaged.type;
        const data = unpackaged.data;
        const name = `${file.name}.${type}`;

        const blob = new Blob([data], {
          type: `application/x.scratch.${type}`
        });
        blob.name = name;
        return blob;
      } catch (e) {
        if (e && e.skyPasswordRequired) {
          const pw = await askPassword(false, file.name);
          if (!pw) {
            throw e;
          }
          return attempt(pw);
        }
        if (e && e.skyWrongPassword) {
          const pw = await askPassword(true, file.name);
          if (!pw) {
            throw e;
          }
          return attempt(pw);
        }
        throw e;
      }
    };
    return attempt(null);
  };

  const handleFiles = async (list) => {
    if (!list || !list.length) {
      return;
    }
    // 新一轮解包前清掉上一次的下载地址，避免内存泄漏
    for (const old of results) {
      if (old.url) {
        URL.revokeObjectURL(old.url);
      }
    }
    results = [];

    for (const file of list) {
      const result = {
        name: file.name,
        statusKey: 'unpackager.processing',
        blob: null,
        url: '',
        error: false,
        stack: ''
      };
      results = [...results, result];
      try {
        const blob = await processFile(file);
        result.blob = blob;
        result.url = URL.createObjectURL(blob);
        result.statusKey = 'unpackager.done';
      } catch (e) {
        console.error(e);
        result.error = true;
        result.statusKey = 'unpackager.failed';
        result.stack = (e && e.stack) ? e.stack : String(e);
      }
      results = [...results];
    }
  };

  const onInputChange = (event) => {
    if (event.target.files && event.target.files.length) {
      // 先快照文件列表：随后清空 input.value 会同步清空 live FileList，导致多选只处理第一个文件
      handleFiles(Array.from(event.target.files));
    }
    event.target.value = '';
  };

  const isFileDrag = (e) => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));

  const onDragOver = (e) => {
    if (isFileDrag(e)) {
      e.preventDefault();
      dragging = true;
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const onDragLeave = () => {
    dragging = false;
  };

  const onDrop = (e) => {
    dragging = false;
    if (isFileDrag(e)) {
      e.preventDefault();
      handleFiles(e.dataTransfer.files);
    }
  };

  const formatSize = (size) => `${(size / 1000 / 1000).toFixed(2)}MB`;
</script>

<svelte:window on:dragover={onDragOver} on:dragleave={onDragLeave} on:drop={onDrop} on:keydown={onWindowKeydown} />

<div class="unpack-primary" class:has-results={results.length > 0}>
  <Section>
    <h2 class="section-title">{$_('unpackager.title')}</h2>
    <p class="section-desc">{$_('unpackager.description')}</p>

    <div
      class="dropzone"
      class:is-dragging={dragging}
      role="button"
      tabindex="0"
      aria-label={$_('unpackager.chooseFile')}
      on:click={openFileDialog}
      on:keydown={onZoneKeydown}
    >
      <span class="dropzone-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 16V4" />
          <path d="M8 8l4-4 4 4" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
      </span>
      <span class="dropzone-title">
        {dragging ? $_('unpackager.dropActive') : $_('unpackager.chooseFile')}
      </span>
      <span class="dropzone-hint">{$_('unpackager.dropHint')}</span>
      <span class="dropzone-formats">{$_('unpackager.formatsHint')}</span>
    </div>

    <input
      bind:this={fileInputElement}
      class="file-input"
      type="file"
      accept=".zip,.html"
      multiple
      autocomplete="off"
      on:change={onInputChange}
    />

    <p class="notice">{$_('unpackager.notice')}</p>
  </Section>

  {#if results.length > 0}
    <div class="unpack-results">
      <Section>
        <h2 class="section-title">{$_('unpackager.results')}</h2>
        <ul class="project-list">
          {#each results as result}
            <li class="project" class:success={result.blob} class:error={result.error}>
              <div class="project-title">{result.name}</div>
              {#if result.blob}
                <div class="project-body">
                  <a class="sky-btn sky-btn--secondary" href={result.url} download={result.blob.name}>
                    {$_('unpackager.download')
                      .replace('{name}', result.blob.name)
                      .replace('{size}', formatSize(result.blob.size))}
                  </a>
                </div>
              {:else if result.error}
                <div class="project-body">
                  <p class="project-status">{$_('unpackager.failed')}</p>
                  <p class="project-status">
                    <a class="doc-link" href={MANUAL_REQUEST_URL} target="_blank" rel="noopener noreferrer">
                      {$_('unpackager.manualRequest')}
                    </a>
                  </p>
                  <pre class="error-stack">{result.stack}</pre>
                </div>
              {:else}
                <div class="project-body">
                  <p class="project-status is-muted">{$_('unpackager.processing')}</p>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </Section>
    </div>
  {/if}

  <button
    bind:this={moreButtonElement}
    type="button"
    class="sky-btn sky-btn--secondary unpack-more-btn"
    aria-haspopup="dialog"
    aria-expanded={drawerOpen}
    aria-controls="unpack-more-drawer"
    on:click={openDrawer}
  >
    <span>{$_('unpackager.more')}</span>
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 15l6-6 6 6" />
    </svg>
  </button>
</div>

{#if drawerOpen}
  <div class="drawer-layer">
    <button
      type="button"
      class="drawer-backdrop"
      aria-label={$_('unpackager.closeMore')}
      on:click={closeDrawer}
      transition:fade={{duration: 180}}
    ></button>
    <aside
      id="unpack-more-drawer"
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unpack-more-title"
      transition:fly={{y: 600, duration: 300, easing: cubicOut}}
    >
      <div class="drawer-handle" aria-hidden="true"></div>
      <header class="drawer-header">
        <h2 id="unpack-more-title" class="drawer-title">{$_('unpackager.moreTitle')}</h2>
        <button
          type="button"
          class="drawer-close"
          aria-label={$_('unpackager.closeMore')}
          on:click={closeDrawer}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div class="drawer-body">
        <div class="doc-section">
          <h3 class="doc-title">{$_('unpackager.manualTitle')}</h3>
          <p class="doc-text">
            {$_('unpackager.manualTextPrefix')}<a
              class="doc-link"
              href={MANUAL_REQUEST_URL}
              target="_blank"
              rel="noopener noreferrer"
            >{$_('unpackager.manualLinkText')}</a>{$_('unpackager.manualTextSuffix')}
          </p>
          <p class="doc-text">{$_('unpackager.manualText2')}</p>
        </div>

        <div class="doc-section">
          <h3 class="doc-title">{$_('unpackager.supportedTitle')}</h3>
          <p class="doc-text">{$_('unpackager.supportedIntro')}</p>
          <ul class="doc-list">
            <li>
              <a class="doc-link" href={TURBOWARP_PACKAGER_URL} target="_blank" rel="noopener noreferrer">{$_('unpackager.supportedTurbowarp')}</a>{$_('unpackager.supportedTurbowarpRest')}
            </li>
            <li>
              <a class="doc-link" href={FORKPHORUS_PACKAGER_URL} target="_blank" rel="noopener noreferrer">{$_('unpackager.supportedForkphorus')}</a>{$_('unpackager.supportedForkphorusRest')}
            </li>
            <li>
              <a class="doc-link" href={HTMLIFIER_URL} target="_blank" rel="noopener noreferrer">{$_('unpackager.supportedHtmlifier')}</a>{$_('unpackager.supportedHtmlifierRest')}
            </li>
          </ul>
        </div>

        <div class="doc-section">
          <h3 class="doc-title">{$_('unpackager.codeTitle')}</h3>
          <p class="doc-text">
            {$_('unpackager.codeTextPrefix')}<a
              class="doc-link"
              href={SOURCE_CODE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >{$_('unpackager.codeLinkText')}</a>{$_('unpackager.codeTextSuffix')}
          </p>
        </div>

        <div class="doc-section">
          <h3 class="doc-title">{$_('unpackager.privacyTitle')}</h3>
          <p class="doc-text">{$_('unpackager.privacyText')}</p>
        </div>

        <div class="doc-section">
          <h3 class="doc-title">{$_('unpackager.dontWantTitle')}</h3>
          <p class="doc-text">{$_('unpackager.dontWant1')}</p>
          <p class="doc-text">{$_('unpackager.dontWant2')}</p>
          <p class="doc-text">{$_('unpackager.dontWant3')}</p>
          <p class="doc-text">{$_('unpackager.dontWant4')}</p>
        </div>
      </div>
    </aside>
  </div>
{/if}

<div class="drag-effect" class:visible={dragging}></div>

{#if passwordRequest}
  <div class="sky-dialog-overlay">
    <div class="sky-dialog">
      <h3 class="dialog-title">{$_('unpackager.encryptedTitle')}</h3>
      <p class="dialog-text">
        {passwordRequest.fileName
          ? $_('unpackager.encryptedFile').replace('{filename}', passwordRequest.fileName)
          : $_('unpackager.encryptedGeneric')}
      </p>
      <input
        class="sky-field dialog-input"
        type="password"
        autocomplete="off"
        placeholder={$_('unpackager.password')}
        bind:value={passwordValue}
        on:keydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitPassword();
          }
        }}
      />
      <p class="dialog-error">{passwordRequest.wrongPassword ? $_('unpackager.wrongPassword') : ''}</p>
      <div class="dialog-actions">
        <button type="button" class="sky-btn" on:click={submitPassword}>{$_('unpackager.unlock')}</button>
        <button type="button" class="sky-btn sky-btn--secondary" on:click={cancelPassword}>
          {$_('unpackager.cancel')}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* ---------- 主内容：居中主卡片 + 更多入口 ---------- */
  .unpack-primary {
    width: min(100%, var(--sky-content-width));
    max-height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--sky-space-3);
  }
  .unpack-primary :global(.card) {
    margin: 0;
  }
  .unpack-results {
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .unpack-results :global(.card) {
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 10px var(--sky-space-4);
    overflow: hidden;
  }
  .unpack-results .section-title {
    margin-bottom: var(--sky-space-2);
    font-size: var(--sky-font-size-base);
  }
  .unpack-results .project-list {
    min-height: 0;
    max-height: clamp(48px, calc(100vh - 558px), 180px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-right: 2px;
  }

  .unpack-more-btn {
    align-self: center;
    min-height: 38px;
    padding: 0 var(--sky-space-5);
    border-radius: var(--sky-radius-pill);
    box-shadow: var(--sky-shadow-xs);
  }

  /* 出现解包结果时压缩主卡片纵向留白，保证主页面不出现纵向滚动条 */
  .unpack-primary.has-results {
    gap: 10px;
  }
  .unpack-primary.has-results > :global(.card) {
    padding: 18px var(--sky-space-5);
  }
  .unpack-primary.has-results .section-desc {
    margin-bottom: var(--sky-space-3);
  }
  .unpack-primary.has-results .dropzone {
    gap: 2px;
    padding: var(--sky-space-4) var(--sky-space-5);
  }
  .unpack-primary.has-results .dropzone-icon {
    width: 36px;
    height: 36px;
    margin-bottom: 2px;
  }
  .unpack-primary.has-results .dropzone-icon svg {
    width: 22px;
    height: 22px;
  }
  .unpack-primary.has-results .dropzone-formats {
    display: none;
  }
  .unpack-primary.has-results .notice {
    margin-top: var(--sky-space-3);
    padding: var(--sky-space-2) var(--sky-space-3);
  }

  .section-title {
    margin: 0 0 var(--sky-space-2) 0;
    font-size: var(--sky-font-size-lg);
    font-weight: 700;
    color: var(--sky-text);
    letter-spacing: 0.01em;
  }

  .section-desc {
    margin: 0 0 var(--sky-space-4) 0;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
  }

  /* ---------- 文件投放区（替换浏览器默认 file 控件） ---------- */
  .dropzone {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sky-space-1);
    padding: var(--sky-space-7) var(--sky-space-5);
    border: 2px dashed var(--sky-border-strong);
    border-radius: var(--sky-radius-lg);
    background-color: var(--sky-surface-muted);
    text-align: center;
    cursor: pointer;
    user-select: none;
    transition: background-color var(--sky-transition), border-color var(--sky-transition),
      transform var(--sky-transition), box-shadow var(--sky-transition);
  }
  .dropzone:hover {
    border-color: var(--sky-accent);
    background-color: var(--sky-accent-soft);
  }
  .dropzone:active {
    transform: translateY(1px);
  }
  .dropzone:focus-visible {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  .dropzone.is-dragging {
    border-color: var(--sky-accent);
    background-color: var(--sky-accent-soft);
    transform: translateY(1px);
  }

  .dropzone-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    margin-bottom: var(--sky-space-1);
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-surface);
    border: 1px solid var(--sky-border);
    color: var(--sky-accent);
    transition: border-color var(--sky-transition), color var(--sky-transition);
  }
  .dropzone:hover .dropzone-icon,
  .dropzone.is-dragging .dropzone-icon {
    border-color: var(--sky-accent);
  }

  .dropzone-title {
    font-size: var(--sky-font-size-base);
    font-weight: 600;
    color: var(--sky-text);
  }

  .dropzone-hint {
    font-size: var(--sky-font-size-sm);
    color: var(--sky-text-muted);
  }

  .dropzone-formats {
    margin-top: var(--sky-space-1);
    font-size: var(--sky-font-size-xs);
    color: var(--sky-text-muted);
  }

  .file-input {
    display: none;
  }

  .notice {
    margin: var(--sky-space-4) 0 0 0;
    padding: var(--sky-space-3) var(--sky-space-4);
    border: 1px solid #f0b429;
    border-radius: var(--sky-radius-sm);
    background-color: #fff8e6;
    color: #6b4a00;
    font-size: var(--sky-font-size-xs);
    line-height: var(--sky-leading);
    box-sizing: border-box;
  }
  :global([theme="dark"]) .notice {
    border-color: #8a6a1f;
    background-color: #241f12;
    color: #e8cf9a;
  }

  /* ---------- 解包结果 ---------- */
  .project-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sky-space-3);
  }

  .project {
    --project-border: var(--sky-border-strong);
    --project-bg: var(--sky-surface-muted);
    padding: var(--sky-space-3) var(--sky-space-4);
    border: 1px solid var(--project-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--project-bg);
    box-sizing: border-box;
    transition: background-color var(--sky-transition), border-color var(--sky-transition);
  }
  .project.success {
    --project-border: #2f9e44;
    --project-bg: #f0fbf3;
  }
  .project.error {
    --project-border: #e03131;
    --project-bg: #fff2f2;
  }
  :global([theme="dark"]) .project.success {
    --project-border: #3fae5a;
    --project-bg: #12241a;
  }
  :global([theme="dark"]) .project.error {
    --project-border: #f06565;
    --project-bg: #291616;
  }

  .project-title {
    font-size: var(--sky-font-size-sm);
    font-weight: 600;
    color: var(--sky-text);
    overflow-wrap: anywhere;
  }

  .project-body {
    margin-top: var(--sky-space-3);
  }

  .project-status {
    margin: 0;
    font-size: var(--sky-font-size-sm);
    color: var(--sky-text);
    line-height: var(--sky-leading);
  }
  .project-status.is-muted {
    color: var(--sky-text-muted);
  }

  .error-stack {
    margin: var(--sky-space-3) 0 0 0;
    padding: var(--sky-space-3);
    max-height: 200px;
    overflow: auto;
    border: 1px solid var(--project-border);
    border-radius: var(--sky-radius-sm);
    background-color: var(--sky-surface);
    color: var(--sky-text-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: var(--sky-font-size-xs);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  /* ---------- 文档说明区 ---------- */
  .doc-section + .doc-section {
    margin-top: var(--sky-space-5);
    padding-top: var(--sky-space-5);
    border-top: 1px solid var(--sky-border);
  }

  .doc-title {
    margin: 0 0 var(--sky-space-2) 0;
    font-size: var(--sky-font-size-base);
    font-weight: 700;
    color: var(--sky-text);
  }

  .doc-text {
    margin: 0 0 var(--sky-space-2) 0;
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
    color: var(--sky-text-muted);
  }
  .doc-text:last-child {
    margin-bottom: 0;
  }

  .doc-list {
    margin: 0;
    padding-left: var(--sky-space-5);
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
    color: var(--sky-text-muted);
  }
  .doc-list li + li {
    margin-top: var(--sky-space-2);
  }

  .doc-link {
    color: var(--sky-accent);
    font-weight: 600;
    text-decoration: none;
    border-radius: var(--sky-radius-sm);
    transition: color var(--sky-transition);
  }
  .doc-link:hover {
    color: var(--sky-accent-hover);
    text-decoration: underline;
  }
  .doc-link:active {
    color: var(--sky-accent-active);
  }
  .doc-link:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: 2px;
  }

  /* ---------- 更多信息底部抽屉 ---------- */
  .drawer-layer {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
  .drawer-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background-color: rgba(15, 18, 22, 0.48);
    cursor: pointer;
  }
  :global([theme="dark"]) .drawer-backdrop {
    background-color: rgba(0, 0, 0, 0.64);
  }
  .drawer-backdrop:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: -4px;
  }
  .drawer-panel {
    position: relative;
    z-index: 1;
    width: min(100vw, 780px);
    max-height: min(76vh, 560px);
    min-height: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-bottom: none;
    border-radius: var(--sky-radius-xl) var(--sky-radius-xl) 0 0;
    background-color: var(--sky-surface);
    color: var(--sky-text);
    box-shadow: 0 -12px 32px rgba(16, 24, 40, 0.18);
    overflow: hidden;
  }
  :global([theme="dark"]) .drawer-panel {
    box-shadow: 0 -14px 36px rgba(0, 0, 0, 0.5);
  }
  .drawer-handle {
    flex: 0 0 auto;
    width: 40px;
    height: 4px;
    margin: 10px auto 0;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-border-strong);
  }
  .drawer-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sky-space-3);
    padding: 8px var(--sky-space-6) 12px;
    border-bottom: 1px solid var(--sky-border);
  }
  .drawer-title {
    margin: 0;
    font-size: var(--sky-font-size-base);
    font-weight: 700;
    color: var(--sky-text);
    letter-spacing: 0.01em;
  }
  .drawer-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--sky-radius-md);
    background-color: transparent;
    color: var(--sky-text-muted);
    cursor: pointer;
    transition: background-color var(--sky-transition), color var(--sky-transition),
      border-color var(--sky-transition);
  }
  .drawer-close:hover {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
  }
  .drawer-close:active {
    background-color: var(--sky-border);
  }
  .drawer-close:focus-visible {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  .drawer-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--sky-space-5) var(--sky-space-6) 28px;
  }
  .drawer-body::-webkit-scrollbar {
    width: 8px;
  }
  .drawer-body::-webkit-scrollbar-track {
    background: transparent;
  }
  .drawer-body::-webkit-scrollbar-thumb {
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-border-strong);
  }

  @media (max-width: 640px) {
    .drawer-header {
      padding-left: var(--sky-space-4);
      padding-right: var(--sky-space-4);
    }
    .drawer-body {
      padding: var(--sky-space-4) var(--sky-space-4) var(--sky-space-6);
    }
  }

  /* ---------- 全屏拖拽提示 ---------- */
  .drag-effect {
    opacity: 0;
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    border: 3px dashed var(--sky-accent);
    border-radius: var(--sky-radius-xl);
    background-color: var(--sky-accent-soft);
    pointer-events: none;
    transition: opacity var(--sky-transition);
    z-index: 5000;
  }
  .drag-effect.visible {
    opacity: 0.9;
  }

  /* ---------- 密码对话框 ---------- */
  .sky-dialog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    background: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: var(--sky-space-4);
  }

  .sky-dialog {
    width: 100%;
    max-width: 380px;
    padding: var(--sky-space-6);
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-lg);
    background-color: var(--sky-surface);
    color: var(--sky-text);
    box-shadow: var(--sky-shadow-md);
  }

  .dialog-title {
    margin: 0 0 var(--sky-space-2) 0;
    font-size: var(--sky-font-size-base);
    font-weight: 700;
  }

  .dialog-text {
    margin: 0 0 var(--sky-space-3) 0;
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
    color: var(--sky-text-muted);
  }

  .dialog-input {
    width: 100%;
    box-sizing: border-box;
  }

  .dialog-error {
    min-height: 18px;
    margin: var(--sky-space-2) 0 0 0;
    font-size: var(--sky-font-size-xs);
    color: #e03131;
  }
  :global([theme="dark"]) .dialog-error {
    color: #f06565;
  }

  .dialog-actions {
    display: flex;
    gap: var(--sky-space-2);
    justify-content: flex-end;
    margin-top: var(--sky-space-4);
  }
</style>
