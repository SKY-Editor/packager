<script>
  import {onDestroy, createEventDispatcher, tick} from 'svelte';
  // Standard JSON can't represent values such as Infinity, which some options use.
  import * as ExtendedJSON from '@turbowarp/json';
  import {_} from '../locales/';
  import {slide, fade, fly} from 'svelte/transition';
  import {cubicOut} from 'svelte/easing';
  import PackPage from './PackPage.svelte';
  import Button from '../p4/Button.svelte';
  import ImageInput from './ImageInput.svelte';
  import CustomExtensions from '../p4/CustomExtensions.svelte';
  import LearnMore from './LearnMore.svelte';
  import ColorPicker from './ColorPicker.svelte';
  import Downloads from './Downloads.svelte';
  import writablePersistentStore from './persistent-store';
  import fileStore from './file-store';
  import {progress, currentTask, error} from './stores';
  import Preview from './preview';
  import deepClone from './deep-clone';
  import Packager from '../packager/web/export';
  import Task from './task';
  import downloadURL from './download-url';
  import {recursivelySerializeBlobs, recursivelyDeserializeBlobs} from './blob-serializer';
  import {readAsText} from '../common/readers';
  import merge from './merge';
  import DropArea from './DropArea.svelte';
  import {APP_NAME} from '../packager/brand';

  export let projectData;
  export let title;
  export let activePage = 'runtime';

  const dispatch = createEventDispatcher();

  const cloudVariables = projectData.project.analysis.stageVariables
    .filter(i => i.isCloud)
    .map(i => i.name);

  const defaultOptions = Packager.DEFAULT_OPTIONS();
  defaultOptions.projectId = projectData.projectId || `p4-${projectData.uniqueId}`;
  for (const variable of cloudVariables) {
    defaultOptions.cloudVariables.custom[variable] = 'ws';
  }
  defaultOptions.app.packageName = Packager.getDefaultPackageNameFromFileName(projectData.title);
  defaultOptions.app.windowTitle = Packager.getWindowTitleFromFileName(projectData.title);
  defaultOptions.extensions = projectData.project.analysis.extensions;
  const options = writablePersistentStore(`PackagerOptions.${projectData.uniqueId}`, defaultOptions);

  // Compatibility with https://github.com/TurboWarp/packager/commit/f66199abd1c896c11aa69247275a1594fdfc95b8
  $options.extensions = $options.extensions.map(i => {
    if (typeof i === 'object' && i) return i.url || '';
    return i;
  });

  // Infinite clones used to be stored as a big number instead of actual `Infinity`.
  const ALMOST_INFINITY = 9999999999;
  if ($options.maxClones === ALMOST_INFINITY) {
    $options.maxClones = Infinity;
  }

  const hasMagicComment = (magic) => projectData.project.analysis.stageComments.find(
    (text) => text.split('\n').find((line) => line.endsWith(magic))
  );
  const hasSettingsStoredInProject = hasMagicComment(' // _twconfig_');

  let result = null;
  // Encryption level ('none' | 'password' | 'permanent'). The password itself
  // is kept out of the persistent store on purpose so it is never written to
  // localStorage / exported settings.
  let encryption = 'none';
  let password = '';
  let previewer = null;
  const resetResult = () => {
    previewer = null;
    if (result) {
      URL.revokeObjectURL(result.url);
    }
    result = null;
  }
  $: if (previewer) {
    previewer.setProgress($progress.progress, $progress.text);
  }
  $: $options, resetResult(), currentTask.abort();

  const icon = fileStore.writableFileStore(`PackagerOptions.icon.${projectData.uniqueId}`);
  $: $options.app.icon = $icon;

  const customCursorIcon = fileStore.writableFileStore(`PackagerOptions.customCursorIcon.${projectData.uniqueId}`);
  $: $options.cursor.custom = $customCursorIcon;

  const loadingScreenImage = fileStore.writableFileStore(`PackagerOptions.loadingScreenImage.${projectData.uniqueId}`);
  $: $options.loadingScreen.image = $loadingScreenImage;

  $: title = $options.app.windowTitle;

  // 让外层分页导航知道当前输出目标，从而决定是否显示“应用设置”分页。
  $: dispatch('targetchange', $options.target);

  const setOptions = (newOptions) => {
    $options = newOptions;
    $icon = $options.app.icon;
    $customCursorIcon = $options.cursor.custom;
    $loadingScreenImage = $options.loadingScreen.image;
  };

  const OTHER_ENVIRONMENT_VALUES = [
    'zip-one-asset',
    'electron-win64',
    'electron-win-arm',
    'electron-mac',
    'electron-linux-arm32',
    'electron-linux-arm64',
    'nwjs-win32',
    'nwjs-win64',
    'nwjs-mac',
    'nwjs-linux-x64'
  ];
  let otherDrawerOpen = false;
  let otherDrawerButtonElement = null;
  let otherDrawerCloseElement = null;
  $: otherEnvironmentsSelected = OTHER_ENVIRONMENT_VALUES.includes($options.target);
  $: if (activePage !== 'target' && otherDrawerOpen) {
    otherDrawerOpen = false;
  }
  const openOtherDrawer = async () => {
    otherDrawerOpen = true;
    await tick();
    if (otherDrawerCloseElement) {
      otherDrawerCloseElement.focus({preventScroll: true});
    }
  };
  const closeOtherDrawer = () => {
    otherDrawerOpen = false;
    if (otherDrawerButtonElement) {
      otherDrawerButtonElement.focus({preventScroll: true});
    }
  };
  let notesDrawerOpen = false;
  let notesDrawerButtonElement = null;
  let notesDrawerCloseElement = null;
  $: if (activePage !== 'platform' && notesDrawerOpen) {
    notesDrawerOpen = false;
  }
  const openNotesDrawer = async () => {
    notesDrawerOpen = true;
    await tick();
    if (notesDrawerCloseElement) {
      notesDrawerCloseElement.focus({preventScroll: true});
    }
  };
  const closeNotesDrawer = () => {
    notesDrawerOpen = false;
    if (notesDrawerButtonElement) {
      notesDrawerButtonElement.focus({preventScroll: true});
    }
  };
  const onWindowKeydown = (event) => {
    if (event.key === 'Escape') {
      if (otherDrawerOpen) {
        event.preventDefault();
        closeOtherDrawer();
      } else if (notesDrawerOpen) {
        event.preventDefault();
        closeNotesDrawer();
      }
    }
  };

  
  const automaticallyCenterCursor = () => {
    const icon = $customCursorIcon;
    const url = URL.createObjectURL(icon)
    const image = new Image();
    const cleanup = () => {
      image.onerror = null;
      image.onload = null;
      URL.revokeObjectURL(url);
    };
    image.onload = () => {
      $options.cursor.center.x = Math.round(image.width / 2);
      $options.cursor.center.y = Math.round(image.height / 2);
      cleanup();
    };
    image.onerror = () => {
      cleanup();
      $error = new Error('Image could not be loaded');
      throw $error;
    };
    image.src = url;
  };

  const runPackager = async (task, options) => {
    const packager = new Packager();
    packager.options = options;
    packager.project = projectData.project;

    task.addEventListener('abort', () => {
      packager.abort();
    });

    task.setProgressText($_('progress.loadingScripts'));

    packager.addEventListener('fetch-extensions', ({detail}) => {
      task.setProgressText($_('progress.downloadingExtensions'));
      task.setProgress(detail.progress);
    });
    packager.addEventListener('large-asset-fetch', ({detail}) => {
      let thing;
      if (detail.asset.startsWith('nwjs-')) {
        thing = 'NW.js';
      } else if (detail.asset.startsWith('electron-')) {
        thing = 'Electron';
      } else if (detail.asset === 'webview-mac') {
        thing = 'WKWebView';
      } else if (detail.asset === 'steamworks.js') {
        thing = 'Steamworks.js';
      }
      if (thing) {
        task.setProgressText($_('progress.loadingLargeAsset').replace('{thing}', thing));
      }
      task.setProgress(detail.progress);
    });
    packager.addEventListener('zip-progress', ({detail}) => {
      task.setProgressText($_('progress.compressingProject'));
      task.setProgress(detail.progress);
    });

    const result = await packager.package();
    result.blob = new Blob([result.data], {
      type: result.type
    });
    result.url = URL.createObjectURL(result.blob);
    return result;
  };

  const pack = async () => {
    resetResult();
    const task = new Task();
    const optionsClone = deepClone($options);
    optionsClone.encryption = encryption;
    optionsClone.password = password;
    result = await task.do(runPackager(task, optionsClone));
    task.done();
    downloadURL(result.filename, result.url);
  };

  const preview = async () => {
    resetResult();
    previewer = new Preview();
    const task = new Task();
    const optionsClone = deepClone($options);
    optionsClone.target = 'html';
    optionsClone.encryption = encryption;
    optionsClone.password = password;
    try {
      result = await task.do(runPackager(task, optionsClone));
      task.done();
      previewer.setContent(result.blob);
    } catch (e) {
      previewer.close();
    }
  };

  const resetOptions = (properties) => {
    for (const key of properties) {
      let current = $options;
      let defaults = defaultOptions;
      const parts = key.split('.');
      const lastPart = parts.pop();
      for (const i of parts) {
        current = current[i];
        defaults = defaults[i];
      }
      current[lastPart] = deepClone(defaults[lastPart]);
    }
    $options = $options;
  };

  const resetAll = () => {
    if (confirm($_('reset.confirmAll'))) {
      resetOptions(Object.keys($options));
      $icon = null;
      $customCursorIcon = null;
      $loadingScreenImage = null;
    }
  };

  const exportOptions = async () => {
    const exported = await recursivelySerializeBlobs($options);
    const blob = new Blob([ExtendedJSON.stringify(exported)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const formattedAppName = APP_NAME
      .replace(/[^a-z0-9 ]/gi, '')
      .replace(/ /g, '-')
      .toLowerCase();
    downloadURL(`${formattedAppName}-settings.json`, url);
    URL.revokeObjectURL(url);
  };
    
  const importOptions = async () => {
    const input = document.createElement("input");
    input.type = 'file';
    input.accept = '.json';
    input.addEventListener('change', (e) => {
      importOptionsFromDataTransfer(e.target);
    });
    document.body.appendChild(input);
    input.click();
    input.remove();
  };

  const importOptionsFromDataTransfer = async (dataTransfer) => {
    const file = dataTransfer.files[0];
    if (!file) {
      // Should never happen.
      return;
    }
    try {
      const text = await readAsText(file);
      const parsed = ExtendedJSON.parse(text);
      const deserialized = recursivelyDeserializeBlobs(parsed);
      const copiedDefaultOptions = deepClone(defaultOptions);
      const mergedWithDefaults = merge(deserialized, copiedDefaultOptions);
      if (mergedWithDefaults.maxClones === ALMOST_INFINITY) {
        mergedWithDefaults.maxClones = Infinity;
      }

      const isUnsafe = Packager.usesUnsafeOptions(mergedWithDefaults);
      if (!isUnsafe || confirm($_('options.confirmImportUnsafe'))) {
        setOptions(mergedWithDefaults);
      }
    } catch (e) {
      $error = e;
    }
  };

  onDestroy(() => {
    if (result) {
      URL.revokeObjectURL(result.url);
    }
  });
</script>

<style>
  .pack-page-panel[hidden] {
    display: none;
  }
  .option {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
    min-height: 44px;
    margin: 0;
    padding: 6px 12px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
    font-size: var(--sky-font-size-sm);
    line-height: 1.4;
    overflow-wrap: break-word;
    transition:
      border-color var(--sky-transition),
      background-color var(--sky-transition);
  }
  .option input[type="text"],
  .option input[type="number"],
  .option input[type="password"],
  .option select {
    min-height: 32px;
    height: 32px;
    padding-top: 0;
    padding-bottom: 0;
    font-size: var(--sky-font-size-sm);
  }
  .option select {
    padding-right: 28px;
    padding-left: 10px;
    background-position: right 10px center;
  }
  .option input[type="text"],
  .option input[type="password"] {
    padding-left: 10px;
  }
  label.option {
    cursor: pointer;
  }
  label.option:hover {
    border-color: var(--sky-border-strong);
    background-color: var(--sky-surface);
  }
  .option > label {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--sky-space-2);
    cursor: pointer;
  }
  .option input[type="checkbox"],
  .option input[type="radio"] {
    margin: 0;
  }
  .option > a {
    flex: 0 0 auto;
    margin-left: auto;
  }
  .option.stack {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 8px 12px;
  }
  .option.stack :global(textarea) {
    height: 86px;
  }
  .field-caption {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--sky-space-2);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    font-weight: 600;
    line-height: 1.4;
  }
  .field-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 12px;
    margin-bottom: 10px;
  }
  .field-grid.three {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .field-grid.single {
    grid-template-columns: minmax(0, 1fr);
  }
  .field-grid .span-2 {
    grid-column: 1 / -1;
  }
  .field-grid.spaced-top,
  .spaced-top {
    margin-top: 10px;
  }
  .field-grid:last-child {
    margin-bottom: 0;
  }
  .page-section {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .section-heading {
    margin: 0 0 8px;
    padding: 0;
    border-top: none;
  }
  .option-group {
    margin-top: 10px;
    padding: 10px 12px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
  }
  .option-group .option {
    min-height: 28px;
    padding: 0;
    border: none;
    border-radius: 0;
    background-color: transparent;
  }
  .option-group label.option:hover {
    border-color: transparent;
    background-color: transparent;
  }
  .option-group .help-link {
    margin: 4px 0 0;
  }
  .help-link {
    display: inline-block;
    margin: 5px 0 0 12px;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    line-height: 1.45;
  }
  .help-link:hover {
    color: var(--sky-accent);
  }
  .field-hint {
    margin: 6px 0 8px 2px;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    line-height: 1.55;
  }
  .field-hint:last-child {
    margin-bottom: 0;
  }
  .notice {
    margin: 0 0 12px;
    padding: 8px 12px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    line-height: 1.5;
  }
  h3 {
    margin: 14px 0 8px;
    padding-top: 10px;
    border-top: 1px solid var(--sky-border);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  h3.first-group {
    margin-top: 0;
    padding-top: 0;
    border-top: none;
  }
  h3.section-heading {
    margin: 0 0 8px;
    padding-top: 0;
    border-top: none;
  }
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-width: 100%;
    height: 100px;
  }
  input[type="text"] {
    width: 200px;
    max-width: 100%;
  }
  input[type="text"].shorter {
    width: 160px;
  }
  input[type="number"] {
    width: 72px;
  }
  input:invalid, .version:placeholder-shown {
    outline: 2px solid red;
  }
  .warning {
    margin: 8px 0;
    padding: 8px 12px;
    box-sizing: border-box;
    border: 1px solid #ffe08a;
    border-radius: var(--sky-radius-md);
    background-color: #fff8e1;
    color: #7a5200;
    font-weight: 600;
    line-height: 1.5;
  }
  :global([theme="dark"]) .warning {
    background-color: #3a2f0f;
    color: #ffd980;
    border-color: #5c4a1a;
  }
  .option.stack .warning {
    margin: 0;
  }
  .cloud-help {
    padding: 10px 12px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
  }
  .cloud-help p {
    margin: 3px 0;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-xs);
    line-height: 1.55;
  }
  .custom-cursor-panel {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }
  .cursor-center-row .axis {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .center-btn {
    min-height: 32px;
    margin-left: auto;
    padding: 0 12px;
  }
  .custom-textarea-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .custom-textarea-grid textarea {
    height: 176px;
  }
  @media (max-width: 720px) {
    .custom-textarea-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .platform-notes-wrap {
    margin-top: 12px;
    padding-top: 10px;
  }
  .other-platforms-wrap {
    margin-top: 8px;
    padding-top: 4px;
  }
  .other-platforms-trigger,
  .platform-notes-trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 46px;
    padding: 0 var(--sky-space-4);
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
    font-family: inherit;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--sky-transition), border-color var(--sky-transition),
      color var(--sky-transition);
  }
  .other-platforms-trigger.has-selection {
    border-color: var(--sky-border-strong);
    background-color: var(--sky-surface);
  }
  .other-platforms-trigger:hover,
  .platform-notes-trigger:hover {
    border-color: var(--sky-border-strong);
    background-color: var(--sky-surface);
    color: var(--sky-accent);
  }
  .other-platforms-trigger:active,
  .platform-notes-trigger:active {
    transform: translateY(0.5px);
  }
  .other-platforms-trigger:focus-visible,
  .platform-notes-trigger:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: -2px;
  }
  .other-platforms-label,
  .platform-notes-label {
    flex: 1 1 auto;
    min-width: 0;
  }
  .other-platforms-chevron,
  .platform-notes-chevron {
    flex: 0 0 auto;
    width: 12px;
    height: 8px;
    color: var(--sky-text-muted);
    transform: rotate(-90deg);
    transition: color var(--sky-transition);
  }
  .other-platforms-trigger:hover .other-platforms-chevron,
  .platform-notes-trigger:hover .platform-notes-chevron {
    color: var(--sky-accent);
  }
  .platform-notes h2 {
    margin: 14px 0 6px;
    color: var(--sky-text);
    font-size: var(--sky-font-size-base);
    font-weight: 700;
  }
  .platform-notes h2:first-child {
    margin-top: 0;
  }
  .platform-notes p,
  .platform-notes ul {
    margin: 6px 0;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    line-height: 1.6;
  }
  .platform-notes ul {
    padding-left: 20px;
  }
  .platform-notes .warning {
    margin: 0 0 10px;
    font-size: var(--sky-font-size-sm);
    font-weight: 600;
  }
  .platform-notes .warning ul {
    margin: 4px 0;
    padding-left: 18px;
  }
  /* ---------- 打包与导出：顶部居中主操作，底部左右分置设置操作 ---------- */
  .pack-page-panel[data-page="package"] :global(.page-body) {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .package-main {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 0;
    padding-top: 10px;
  }
  .package-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
    margin: 0 0 16px;
  }
  .download-hint {
    width: 100%;
    margin: 0;
    padding: 14px 16px;
    box-sizing: border-box;
    border: 1px dashed var(--sky-border-strong);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    text-align: center;
  }
  .download-result {
    width: 100%;
    margin: 0;
  }
  .download-result :global(.card) {
    max-width: none;
    margin: 0;
    padding: 14px 16px;
    border-color: var(--sky-border);
    background-color: var(--sky-surface-muted);
    box-shadow: none;
  }
  .package-footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-top: auto;
    padding-top: 18px;
  }
  .package-settings-block {
    min-width: 0;
  }
  .package-settings-heading {
    margin: 0 0 8px;
    padding-top: 0;
    border-top: none;
  }
  .package-reset-block {
    flex: 0 0 auto;
    margin-left: auto;
  }
  .buttons {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--sky-space-2);
  }
  @media (max-width: 520px) {
    .package-footer {
      flex-wrap: wrap;
    }
  }

  /* ---------- 运行性能：自然双列，不拉伸填满 ---------- */
  .pack-page-panel[data-page="runtime"] .notice {
    margin: 0 0 10px;
    padding: 7px 12px;
  }
  .pack-page-panel[data-page="runtime"] .field-grid {
    gap: 8px 10px;
    margin-bottom: 0;
  }
  .pack-page-panel[data-page="runtime"] .option {
    min-height: 36px;
    padding: 2px 12px;
  }
  .pack-page-panel[data-page="runtime"] .option input[type="number"],
  .pack-page-panel[data-page="runtime"] .option select {
    min-height: 30px;
    height: 30px;
  }

  /* ---------- 启动与安全：各组按内容自然向下排列 ---------- */
  .pack-page-panel[data-page="startup"] .page-section .field-grid {
    margin-bottom: 0;
  }
  .stage-resize-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: stretch;
    gap: 8px 10px;
    margin-top: 10px;
  }
  .stage-resize-grid .option {
    width: auto;
    max-width: none;
  }
  @media (max-width: 720px) {
    .stage-resize-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* ---------- 启动与播放控制 ---------- */
  .pack-page-panel[data-page="controls"] .field-grid.single {
    gap: 10px;
  }
  .pack-page-panel[data-page="controls"] .field-grid.single .option {
    min-height: 46px;
  }

  /* ---------- 播放器 ---------- */
  .pack-page-panel[data-page="player"] .player-top-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    align-items: start;
  }
  .pack-page-panel[data-page="player"] .option.stack {
    gap: 6px;
    padding: 7px 12px;
  }
  .pack-page-panel[data-page="player"] .option.stack :global(.container) {
    min-height: 72px;
  }

  /* ---------- 交互控制 ---------- */
  .pack-page-panel[data-page="interaction"] :global(.page-body) {
    gap: 10px;
  }
  .pack-page-panel[data-page="interaction"] .cursor-type-grid .option {
    min-height: 48px;
  }
  .pack-page-panel[data-page="interaction"] .option-group {
    margin-top: 0;
  }

  /* ---------- 云变量 ---------- */
  .pack-page-panel[data-page="cloud"] :global(.page-body) {
    gap: 10px;
  }
  .pack-page-panel[data-page="cloud"] .field-grid {
    margin-bottom: 0;
  }
  .pack-page-panel[data-page="cloud"] .field-hint {
    margin-top: 2px;
  }

  /* ---------- 自定义 ---------- */
  .pack-page-panel[data-page="custom"] h3 {
    margin-top: 14px;
  }

  /* ---------- 输出目标 ---------- */
  .pack-page-panel[data-page="target"] :global(.page-body) {
    gap: 12px;
  }
  .pack-page-panel[data-page="target"] .page-section .field-grid {
    margin-bottom: 0;
  }
  .pack-page-panel[data-page="target"] .zip-note {
    margin: 0 0 0 2px;
    line-height: 1.4;
  }

  /* ---------- 其它平台底部抽屉 ---------- */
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
  .other-drawer-hint {
    margin: 0 0 12px 2px;
  }
  .other-drawer-grid {
    margin-bottom: 0;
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

  /* ---------- 平台应用设置 ---------- */
  .pack-page-panel[data-page="platform"] :global(.page-body) {
    gap: 6px;
  }
  .pack-page-panel[data-page="platform"] .field-grid {
    margin-bottom: 6px;
  }
</style>


<svelte:window on:keydown={onWindowKeydown} />

<div class="pack-page-panel" data-page="runtime" hidden={activePage !== 'runtime'}>
  <PackPage
    title={$_('packSteps.runtimeTitle')}
    description={$_('packSteps.runtimeDesc')}
    reset={() => {
      resetOptions([
        'turbo',
        'framerate',
        'interpolation',
        'highQualityPen',
        'maxClones',
        'fencing',
        'miscLimits'
      ]);
    }}
  >
    {#if hasSettingsStoredInProject}
      <div class="notice">
        {$_('options.storedWarning')}
      </div>
    {/if}

    <div class="field-grid">
      <label class="option">
        <input type="checkbox" bind:checked={$options.turbo}>
        {$_('options.turbo')}
      </label>
      <div class="option">
        <label>
          {$_('options.framerate')}
          <input type="number" min="0" max="240" bind:value={$options.framerate}>
        </label>
        <LearnMore slug="custom-fps" />
      </div>
      <div class="option">
        <label>
          <input type="checkbox" bind:checked={$options.interpolation}>
          {$_('options.interpolation')}
        </label>
        <LearnMore slug="interpolation" />
      </div>
      <div class="option">
        <label>
          <input type="checkbox" bind:checked={$options.highQualityPen}>
          {$_('options.highQualityPen')}
        </label>
        <LearnMore slug="high-quality-pen" />
      </div>
      <div class="option">
        <label>
          <input type="checkbox" checked={$options.maxClones === Infinity} on:change={(e) => {
            $options.maxClones = e.target.checked ? Infinity : 300;
          }}>
          {$_('options.infiniteClones')}
        </label>
        <LearnMore slug="infinite-clones" />
      </div>
      <div class="option">
        <label>
          <input type="checkbox" checked={!$options.fencing} on:change={(e) => {
            $options.fencing = !e.target.checked;
          }}>
          {$_('options.removeFencing')}
        </label>
        <LearnMore slug="remove-fencing" />
      </div>
      <div class="option span-2">
        <label>
          <input type="checkbox" checked={!$options.miscLimits} on:change={(e) => {
            $options.miscLimits = !e.target.checked;
          }}>
          {$_('options.removeMiscLimits')}
        </label>
        <LearnMore slug="remove-misc-limits" />
      </div>
    </div>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="startup" hidden={activePage !== 'startup'}>
  <PackPage
    title={$_('packSteps.startupTitle')}
    description={$_('packSteps.startupDesc')}
    reset={() => {
      resetOptions([
        'username',
        'closeWhenStopped',
        'stageWidth',
        'stageHeight',
        'resizeMode'
      ]);
    }}
  >
    <section class="page-section">
      <h3 class="section-heading">{$_('packSteps.startupAccessGroup')}</h3>
      <div class="field-grid">
        <label class="option span-2">
          {$_('options.username')}
          <input type="text" class="shorter" bind:value={$options.username}>
        </label>
      </div>
      {#if $options.username !== defaultOptions.username && cloudVariables.length !== 0}
        <p class="warning">
          {$_('options.customUsernameWarning')}
        </p>
      {/if}

      <div class="spaced-top">
        <label class="option">
          {$_('options.encryption')}
          <select class="shorter" bind:value={encryption}>
            <option value="none">{$_('options.encryptionNone')}</option>
            <option value="password">{$_('options.encryptionPassword')}</option>
            <option value="permanent">{$_('options.encryptionPermanent')}</option>
          </select>
        </label>
        {#if encryption === 'password'}
          <label class="option spaced-top">
            {$_('options.password')}
            <input type="password" class="shorter" autocomplete="off" bind:value={password} placeholder={$_('options.passwordPlaceholder')}>
          </label>
          {#if password}
            <p class="warning">
              {$_('options.passwordWarning')}
            </p>
          {/if}
        {/if}
        {#if encryption === 'permanent'}
          <p class="warning">
            {$_('options.encryptionPermanentWarning')}
          </p>
        {/if}
      </div>

      <label class="option spaced-top">
        <input type="checkbox" bind:checked={$options.closeWhenStopped}>
        {$_('options.closeWhenStopped')}
      </label>
    </section>

    <section class="page-section">
      <h3 class="section-heading">{$_('options.stage')}</h3>
      <div class="field-grid">
        <label class="option span-2">
          {$_('options.stageSize')}
          <input type="number" min="1" max="4096" step="1" bind:value={$options.stageWidth}>
          &times;
          <input type="number" min="1" max="4096" step="1" bind:value={$options.stageHeight}>
          <LearnMore slug="custom-stage-size" />
        </label>
      </div>
      <div class="stage-resize-grid">
        <label class="option">
          <input type="radio" name="resize-mode" value="preserve-ratio" bind:group={$options.resizeMode}>
          {$_('options.preserveRatio')}
        </label>
        <label class="option">
          <input type="radio" name="resize-mode" value="stretch" bind:group={$options.resizeMode}>
          {$_('options.stretch')}
        </label>
        <label class="option">
          <input type="radio" name="resize-mode" value="dynamic-resize" bind:group={$options.resizeMode}>
          {$_('options.dynamicResize')}
          <LearnMore slug="packager/dynamic-stage-resize" />
        </label>
      </div>
    </section>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="player" hidden={activePage !== 'player'}>
  <PackPage
    title={$_('packSteps.playerTitle')}
    description={$_('packSteps.playerDesc')}
    reset={() => {
      $icon = null;
      $loadingScreenImage = null;
      resetOptions([
        'app.windowTitle',
        'loadingScreen'
      ]);
    }}
  >
    <div class="field-grid player-top-grid">
      <label class="option">
        {$_('options.pageTitle')}
        <input type="text" bind:value={$options.app.windowTitle}>
      </label>
      <div class="option stack">
        <span class="field-caption">{$_('options.icon')}</span>
        <ImageInput bind:file={$icon} previewSizes={[[64, 64], [32, 32], [16, 16]]} />
      </div>
    </div>

    <h3>{$_('options.loadingScreen')}</h3>
    <div class="field-grid">
      <label class="option">
        <input type="checkbox" bind:checked={$options.loadingScreen.progressBar}>
        {$_('options.showProgressBar')}
      </label>
      <label class="option">
        {$_('options.loadingScreenText')}
        <input type="text" bind:value={$options.loadingScreen.text} placeholder={$_('options.loadingScreenTextPlaceholder')}>
      </label>
    </div>
    <div class="option stack">
      <span class="field-caption">{$_('options.loadingScreenImage')}</span>
      <!-- Display preview at image's native size -->
      <ImageInput bind:file={$loadingScreenImage} previewSizes={[['', '']]} />
    </div>
    {#if $loadingScreenImage}
      <div class="field-grid spaced-top">
        <label class="option">
          <input type="radio" name="loading-screen-mode" value="normal" bind:group={$options.loadingScreen.imageMode}>
          {$_('options.sizeNormal')}
        </label>
        <label class="option">
          <input type="radio" name="loading-screen-mode" value="stretch" bind:group={$options.loadingScreen.imageMode}>
          {$_('options.sizeStretch')}
        </label>
      </div>
    {/if}
  </PackPage>
</div>

<div class="pack-page-panel" data-page="controls" hidden={activePage !== 'controls'}>
  <PackPage
    title={$_('packSteps.controlsTitle')}
    description={$_('packSteps.controlsDesc')}
    reset={() => {
      resetOptions([
        'autoplay',
        'controls'
      ]);
    }}
  >
    <label class="option">
      <input type="checkbox" bind:checked={$options.autoplay}>
      {$_('options.autoplay')}
    </label>
    {#if $options.autoplay}
      <p class="field-hint">
        {$_('options.autoplayHint')}
      </p>
    {/if}

    <h3>{$_('options.controls')}</h3>
    <div class="field-grid single">
      <label class="option">
        <input type="checkbox" bind:checked={$options.controls.greenFlag.enabled}>
        {$_('options.showFlag')}
      </label>
      <label class="option">
        <input type="checkbox" bind:checked={$options.controls.stopAll.enabled}>
        {$_('options.showStop')}
      </label>
      <label class="option">
        <input type="checkbox" bind:checked={$options.controls.pause.enabled}>
        {$_('options.showPause')}
      </label>
      <label class="option">
        <input type="checkbox" bind:checked={$options.controls.fullscreen.enabled}>
        {$_('options.showFullscreen')}
      </label>
    </div>
    <p class="field-hint">{$_('options.controlsHelp')}</p>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="appearance" hidden={activePage !== 'appearance'}>
  <PackPage
    title={$_('packSteps.appearanceTitle')}
    description={$_('packSteps.appearanceDesc')}
    reset={() => {
      resetOptions([
        'appearance',
        'monitors'
      ]);
    }}
  >
    <h3 class="first-group">{$_('options.colors')}</h3>
    <div class="field-grid three">
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="option">
        <ColorPicker bind:value={$options.appearance.background} />
        {$_('options.backgroundColor')}
      </label>
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="option">
        <ColorPicker bind:value={$options.appearance.foreground} />
        {$_('options.foregroundColor')}
      </label>
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="option">
        <ColorPicker bind:value={$options.appearance.accent} />
        {$_('options.accentColor')}
      </label>
    </div>

    <h3>{$_('options.monitors')}</h3>
    <div class="field-grid single">
      <label class="option">
        <input type="checkbox" bind:checked={$options.monitors.editableLists}>
        {$_('options.editableLists')}
      </label>
    </div>
    <div class="field-grid">
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="option">
        <ColorPicker bind:value={$options.monitors.variableColor} />
        {$_('options.variableColor')}
      </label>
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="option">
        <ColorPicker bind:value={$options.monitors.listColor} />
        {$_('options.listColor')}
      </label>
    </div>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="interaction" hidden={activePage !== 'interaction'}>
  <PackPage
    title={$_('packSteps.interactionTitle')}
    description={$_('packSteps.interactionDesc')}
    reset={() => {
      $customCursorIcon = null;
      resetOptions([
        'cursor',
        'chunks'
      ]);
    }}
  >
    <div class="field-grid three cursor-type-grid">
      <label class="option">
        <input type="radio" name="cursor-type" bind:group={$options.cursor.type} value="auto">
        {$_('options.normalCursor')}
      </label>
      <label class="option">
        <input type="radio" name="cursor-type" bind:group={$options.cursor.type} value="none">
        {$_('options.noCursor')}
      </label>
      <label class="option">
        <input type="radio" name="cursor-type" bind:group={$options.cursor.type} value="custom">
        {$_('options.customCursor')}
      </label>
    </div>
    {#if $options.cursor.type === 'custom'}
      <div in:slide|self class="custom-cursor-panel">
        <div class="option stack">
          <ImageInput bind:file={$customCursorIcon} previewSizes={[[32, 32], [16, 16]]} />
          <p class="field-hint">{$_('options.cursorHelp')}</p>
        </div>
        <div class="option cursor-center-row">
          <span>{$_('options.cursorCenter')}</span>
          <!-- X: and Y: intentionally not translated -->
          <span class="axis">X: <input type="number" min="0" bind:value={$options.cursor.center.x}></span>
          <span class="axis">Y: <input type="number" min="0" bind:value={$options.cursor.center.y}></span>
          <button
            class="sky-btn sky-btn--secondary center-btn"
            on:click={automaticallyCenterCursor}
            disabled={!$customCursorIcon}
          >
            {$_('options.automaticallyCenter')}
          </button>
        </div>
      </div>
    {/if}

    <div class="option-group">
      <label class="option">
        <input type="checkbox" bind:checked={$options.chunks.pointerlock}>
        {$_('options.pointerlock')}
      </label>
      <a class="help-link" href="https://experiments.turbowarp.org/pointerlock/" target="_blank" rel="noopener noreferrer">
        {$_('options.pointerlockHelp')}
      </a>
    </div>

    <div class="option-group">
      <label class="option">
        <input type="checkbox" bind:checked={$options.chunks.gamepad}>
        {$_('options.gamepad')}
      </label>
      <a class="help-link" href="https://turbowarp.org/addons#gamepad" target="_blank" rel="noopener noreferrer">
        {$_('options.gamepadHelp')}
      </a>
    </div>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="cloud" hidden={activePage !== 'cloud'}>
  <PackPage
    title={$_('packSteps.cloudTitle')}
    description={$_('packSteps.cloudDesc')}
    reset={cloudVariables.length === 0 ? null : () => {
      resetOptions([
        'cloudVariables'
      ]);
    }}
  >
    {#if cloudVariables.length > 0}
      <div class="field-grid">
        <label class="option">
          {$_('options.mode')}
          <select bind:value={$options.cloudVariables.mode}>
            <option value="ws">{$_('options.cloudVariables-ws')}</option>
            <option value="local">{$_('options.cloudVariables-local')}</option>
            <option value="">{$_('options.cloudVariables-ignore')}</option>
            <option value="custom">{$_('options.cloudVariables-custom')}</option>
          </select>
        </label>

        {#if $options.cloudVariables.mode === 'ws' || $options.cloudVariables.mode === 'custom'}
          <label class="option" transition:fade|local>
            {$_('options.cloudVariablesHost')}
            <!-- Examples of valid values: -->
            <!-- wss://clouddata.turbowarp.org -->
            <!-- ws:localhost:8080 -->
            <input type="text" bind:value={$options.cloudVariables.cloudHost} pattern="wss?:.*">
          </label>
        {/if}
      </div>

      {#if $options.cloudVariables.mode === "custom"}
        <div class="field-grid" transition:fade|local>
          {#each cloudVariables as variable}
            <label class="option">
              <select bind:value={$options.cloudVariables.custom[variable]}>
                <option value="ws">{$_('options.cloudVariables-ws')}</option>
                <option value="local">{$_('options.cloudVariables-local')}</option>
                <option value="">{$_('options.cloudVariables-ignore')}</option>
              </select>
              {variable}
            </label>
          {/each}
        </div>
      {/if}

      <div class="cloud-help">
        <p>{$_('options.cloudVariables-ws-help')}</p>
        <p>{$_('options.cloudVariables-local-help')}</p>
        <p>{$_('options.cloudVariables-ignore-help')}</p>
        <p>{$_('options.cloudVariables-custom-help')}</p>
      </div>

      <div class="field-grid spaced-top">
        <div class="option">
          <label>
            <input type="checkbox" bind:checked={$options.cloudVariables.specialCloudBehaviors}>
            {$_('options.specialCloudBehaviors')}
          </label>
          <LearnMore slug="packager/special-cloud-behaviors" />
        </div>

        <div class="option">
          <label>
            <input type="checkbox" bind:checked={$options.cloudVariables.unsafeCloudBehaviors}>
            {$_('options.unsafeCloudBehaviors')}
          </label>
          <LearnMore slug="packager/special-cloud-behaviors#eval" />
        </div>
      </div>
      {#if $options.cloudVariables.unsafeCloudBehaviors}
        <p class="warning">{$_('options.unsafeCloudBehaviorsWarning')}</p>
      {/if}
      <p class="field-hint">{$_('options.implicitCloudHint').replace('{cloud}', '☁')}</p>
    {:else}
      <p class="field-hint">{$_('options.noCloudVariables')}</p>
    {/if}
  </PackPage>
</div>

<div class="pack-page-panel" data-page="advanced" hidden={activePage !== 'advanced'}>
  <PackPage
    title={$_('packSteps.advancedTitle')}
    description={$_('packSteps.advancedDesc')}
    reset={() => {
      resetOptions([
        'compiler',
        'extensions',
        'bakeExtensions',
        'packagedRuntime',
        'maxTextureDimension'
      ]);
    }}
  >
    <div class="field-grid">
      <div class="option">
        <label>
          <input type="checkbox" bind:checked={$options.compiler.enabled}>
          {$_('options.enableCompiler')}
        </label>
        <LearnMore slug="disable-compiler" />
      </div>
      <div class="option">
        <label>
          <input type="checkbox" bind:checked={$options.compiler.warpTimer}>
          {$_('options.warpTimer')}
        </label>
        <LearnMore slug="warp-timer" />
      </div>
    </div>

    <!-- Ignore because CustomExtensions will have a <textarea> inside it -->
    <div class="option stack">
      <div class="field-caption">
        {$_('options.customExtensions')}
        <!-- TODO: use the user-facing documentation when that becomes available -->
        <LearnMore slug="development/custom-extensions" />
      </div>
      <CustomExtensions bind:extensions={$options.extensions} />
      <p class="warning">{$_('options.customExtensionsSecurity')}</p>
    </div>

    <div class="field-grid spaced-top">
      <label class="option">
        <input type="checkbox" bind:checked={$options.bakeExtensions}>
        {$_('options.bakeExtensions')}
      </label>
      <label class="option">
        <input type="checkbox" bind:checked={$options.packagedRuntime} />
        {$_('options.packagedRuntime')}
      </label>
      <label class="option span-2">
        <input type="checkbox" checked={$options.maxTextureDimension !== defaultOptions.maxTextureDimension} on:change={(e) => {
          $options.maxTextureDimension = defaultOptions.maxTextureDimension * (e.target.checked ? 2 : 1);
        }} />
        {$_('options.maxTextureDimension')}
      </label>
    </div>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="custom" hidden={activePage !== 'custom'}>
  <PackPage
    title={$_('packSteps.customTitle')}
    description={$_('packSteps.customDesc')}
    reset={() => {
      resetOptions([
        'custom',
        'projectId'
      ]);
    }}
  >
    <div class="custom-textarea-grid">
      <div class="option stack">
        <label class="field-caption" for="packager-custom-css">{$_('options.customCSS')}</label>
        <textarea id="packager-custom-css" bind:value={$options.custom.css}></textarea>
      </div>
      <div class="option stack">
        <label class="field-caption" for="packager-custom-js">{$_('options.customJS')}</label>
        <textarea id="packager-custom-js" bind:value={$options.custom.js}></textarea>
      </div>
    </div>

    <h3>{$_('packSteps.projectIdentity')}</h3>
    <label class="option">
      {$_('options.projectId')}
      <input type="text" bind:value={$options.projectId}>
    </label>
    <p class="field-hint">{$_('options.projectIdHelp')}</p>
  </PackPage>
</div>

<div class="pack-page-panel" data-page="target" hidden={activePage !== 'target'}>
  <PackPage
    title={$_('packSteps.targetTitle')}
    description={$_('packSteps.targetDesc')}
    reset={() => {
      resetOptions([
        'target'
      ]);
    }}
  >
    <section class="page-section">
      <h3 class="section-heading">{$_('packSteps.targetWebGroup')}</h3>
      <div class="field-grid">
        <label class="option">
          <input type="radio" name="environment" bind:group={$options.target} value="html">
          {$_('options.html')}
        </label>
        <label class="option">
          <input type="radio" name="environment" bind:group={$options.target} value="zip">
          {$_('options.zip')}
        </label>
      </div>
    </section>

    <section class="page-section">
      <h3 class="section-heading">{$_('packSteps.targetDesktopGroup')}</h3>
      <div class="field-grid">
        <label class="option span-2">
          <input type="radio" name="environment" bind:group={$options.target} value="electron-win32">
          {$_('options.application-win32').replace('{type}', 'Electron')}
        </label>
        <label class="option span-2">
          <input type="radio" name="environment" bind:group={$options.target} value="webview-mac">
          {$_('options.application-mac').replace('{type}', 'WKWebView')}
        </label>
        <label class="option span-2">
          <input type="radio" name="environment" bind:group={$options.target} value="electron-linux64">
          {$_('options.application-linux64').replace('{type}', 'Electron')}
        </label>
      </div>
    </section>

    <div class="other-platforms-wrap">
      <button
        bind:this={otherDrawerButtonElement}
        type="button"
        class="other-platforms-trigger"
        class:has-selection={otherEnvironmentsSelected}
        aria-haspopup="dialog"
        aria-expanded={otherDrawerOpen}
        aria-controls="other-platforms-drawer"
        on:click={openOtherDrawer}
      >
        <span class="other-platforms-label">{$_('options.otherEnvironments')}</span>
        <svg class="other-platforms-chevron" viewBox="0 0 12 8" aria-hidden="true">
          <path
            d="M1 1.5 6 6.5 11 1.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </div>

    {#if $options.target.startsWith('zip')}
      <p class="field-hint zip-note">
        The zip environment is intended to be used for publishing to a website. Other uses such as sending your project to a friend over a chat app or email should use "Plain HTML" instead as zip will not work.
      </p>
    {/if}
  </PackPage>
</div>

<div class="pack-page-panel" data-page="platform" hidden={activePage !== 'platform'}>
  <PackPage
    title={$_('packSteps.platformTitle')}
    description={$_('packSteps.platformDesc')}
    reset={() => {
      resetOptions([
        'app.packageName',
        'app.windowMode',
        'app.escapeBehavior',
        'app.windowControls',
        'app.backgroundThrottling'
      ]);
    }}
  >
    <div class="field-grid">
      <label class="option">
        {$_('options.packageName')}
        <input type="text" bind:value={$options.app.packageName} pattern="[\w \-]+" minlength="1">
      </label>
      <label class="option">
        {$_('options.version')}
        <input type="text" class="version" bind:value={$options.app.version} pattern="\d+\.\d+\.\d+" placeholder="1.0.0" minlength="1">
      </label>
    </div>
    <p class="field-hint">{$_('options.packageNameHelp')}</p>
    <p class="field-hint">{$_('options.versionHelp')}</p>

    {#if $options.target.includes('electron')}
      <div class="field-grid spaced-top">
        <label class="option">
          {$_('options.initalWindowSize')}
          <select bind:value={$options.app.windowMode}>
            <option value="window">{$_('options.startWindow')}</option>
            <option value="maximize">{$_('options.startMaximized')}</option>
            <option value="fullscreen">{$_('options.startFullscreen')}</option>
          </select>
        </label>
        <label class="option">
          {$_('options.escapeBehavior')}
          <select bind:value={$options.app.escapeBehavior}>
            <option value="unfullscreen-only">{$_('options.unFullscreenOnly')}</option>
            <option value="exit-only">{$_('options.exitOnly')}</option>
            <option value="unfullscreen-or-exit">{$_('options.unFullscreenOrExit')}</option>
            <option value="nothing">{$_('options.doNothing')}</option>
          </select>
        </label>
        <label class="option">
          {$_('options.windowControls')}
          <select bind:value={$options.app.windowControls}>
            <option value="default">{$_('options.defaultControls')}</option>
            <option value="frameless">{$_('options.noControls')}</option>
          </select>
        </label>
        <label class="option">
          <input type="checkbox" bind:checked={$options.app.backgroundThrottling}>
          {$_('options.backgroundThrottling')}
        </label>
      </div>
    {/if}

    <div class="platform-notes-wrap">
      <button
        bind:this={notesDrawerButtonElement}
        type="button"
        class="platform-notes-trigger"
        aria-haspopup="dialog"
        aria-expanded={notesDrawerOpen}
        aria-controls="platform-notes-drawer"
        on:click={openNotesDrawer}
      >
        <span class="platform-notes-label">{$_('packSteps.platformNotes')}</span>
        <svg class="platform-notes-chevron" viewBox="0 0 12 8" aria-hidden="true">
          <path
            d="M1 1.5 6 6.5 11 1.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </div>
  </PackPage>
</div>

{#if projectData.project.analysis.usesSteamworks}
  <div class="pack-page-panel" data-page="steamworks" hidden={activePage !== 'steamworks'}>
    <PackPage
      title={$_('packSteps.steamworksTitle')}
      description={$_('packSteps.steamworksDesc')}
      reset={() => {
        resetOptions([
          'steamworks'
        ]);
      }}
    >
      {#if ['electron-win64', 'electron-linux64', 'electron-mac'].includes($options.target)}
        <p>{$_('options.steamworksAvailable').replace('{n}', '480')}</p>
        <div class="field-grid">
          <label class="option">
            {$_('options.steamworksAppId')}
            <input pattern="\d+" minlength="1" bind:value={$options.steamworks.appId}>
          </label>
          <label class="option">
            {$_('options.steamworksOnError')}
            <select bind:value={$options.steamworks.onError}>
              <option value="ignore">{$_('options.steamworksIgnore')}</option>
              <option value="warning">{$_('options.steamworksWarning')}</option>
              <option value="error">{$_('options.steamworksError')}</option>
            </select>
          </label>
        </div>

        {#if $options.target === 'electron-mac'}
          <p class="warning">
            {$_('options.steamworksMacWarning')}
          </p>
        {/if}
      {:else}
        <p>{$_('options.steamworksUnavailable')}</p>
        <ul>
          <li>{$_('options.application-win64').replace('{type}', 'Electron')}</li>
          <li>
            {$_('options.application-mac').replace('{type}', 'Electron')}
            <br>
            {$_('options.steamworksMacWarning')}
          </li>
          <li>{$_('options.application-linux64').replace('{type}', 'Electron')}</li>
        </ul>
      {/if}

      <p>
        <a href="https://extensions.turbowarp.org/steamworks">{$_('options.steamworksDocumentation')}</a>
      </p>
    </PackPage>
  </div>
{/if}

<div class="pack-page-panel" data-page="package" hidden={activePage !== 'package'}>
  <PackPage
    title={$_('packSteps.packageTitle')}
    description={$_('packSteps.packageDesc')}
      >
    <div class="package-main">
      <div class="package-actions">
        <Button on:click={pack} text={$_('options.package')} />
        <Button on:click={preview} secondary text={$_('options.preview')} />
      </div>

      {#if result}
        <div class="download-result">
          <Downloads
            name={result ? result.filename : null}
            url={result ? result.url : null}
            blob={result ? result.blob : null}
          />
        </div>
      {:else if !$progress.visible}
        <div class="download-hint">
          {$_('options.downloadsWillAppearHere')}
        </div>
      {/if}
    </div>

    <div class="package-footer">
      <DropArea on:drop={(e) => importOptionsFromDataTransfer(e.detail)}>
        <div class="package-settings-block">
          <h3 class="package-settings-heading">{$_('packSteps.settingsManagement')}</h3>
          <div class="buttons">
            <div class="button">
              <Button on:click={exportOptions} secondary text={$_('options.export')} />
            </div>
            <div class="button">
              <Button on:click={importOptions} secondary text={$_('options.import')} />
            </div>
          </div>
        </div>
      </DropArea>
      <div class="package-reset-block">
        <Button on:click={resetAll} dangerous text={$_('options.resetAll')} />
      </div>
    </div>
  </PackPage>
</div>

{#if otherDrawerOpen}
  <div class="drawer-layer">
    <button
      type="button"
      class="drawer-backdrop"
      aria-label={$_('options.closeOtherEnvironments')}
      on:click={closeOtherDrawer}
      transition:fade={{duration: 180}}
    ></button>
    <aside
      id="other-platforms-drawer"
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="other-platforms-title"
      transition:fly={{y: 600, duration: 300, easing: cubicOut}}
    >
      <div class="drawer-handle" aria-hidden="true"></div>
      <header class="drawer-header">
        <h2 id="other-platforms-title" class="drawer-title">{$_('options.otherEnvironmentsTitle')}</h2>
        <button
          bind:this={otherDrawerCloseElement}
          type="button"
          class="drawer-close"
          aria-label={$_('options.closeOtherEnvironments')}
          on:click={closeOtherDrawer}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div class="drawer-body">
        <p class="field-hint other-drawer-hint">{$_('options.otherEnvironmentsHelp')}</p>
        <div class="field-grid other-drawer-grid">
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="zip-one-asset">
            {$_('options.zip-one-asset')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="electron-win64">
            {$_('options.application-win64').replace('{type}', 'Electron')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="electron-win-arm">
            {$_('options.application-win-arm').replace('{type}', 'Electron')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="electron-mac">
            {$_('options.application-mac').replace('{type}', 'Electron')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="electron-linux-arm32">
            {$_('options.application-linux-arm32').replace('{type}', 'Electron')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="electron-linux-arm64">
            {$_('options.application-linux-arm64').replace('{type}', 'Electron')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="nwjs-win32">
            {$_('options.application-win32').replace('{type}', 'NW.js')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="nwjs-win64">
            {$_('options.application-win64').replace('{type}', 'NW.js')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="nwjs-mac">
            {$_('options.application-mac').replace('{type}', 'NW.js')}
          </label>
          <label class="option span-2">
            <input type="radio" name="environment" bind:group={$options.target} value="nwjs-linux-x64">
            {$_('options.application-linux64').replace('{type}', 'NW.js')}
          </label>
        </div>
      </div>
    </aside>
  </div>
{/if}

{#if notesDrawerOpen}
  <div class="drawer-layer">
    <button
      type="button"
      class="drawer-backdrop"
      aria-label={$_('options.closePlatformNotes')}
      on:click={closeNotesDrawer}
      transition:fade={{duration: 180}}
    ></button>
    <aside
      id="platform-notes-drawer"
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-notes-title"
      transition:fly={{y: 600, duration: 300, easing: cubicOut}}
    >
      <div class="drawer-handle" aria-hidden="true"></div>
      <header class="drawer-header">
        <h2 id="platform-notes-title" class="drawer-title">{$_('packSteps.platformNotes')}</h2>
        <button
          bind:this={notesDrawerCloseElement}
          type="button"
          class="drawer-close"
          aria-label={$_('options.closePlatformNotes')}
          on:click={closeNotesDrawer}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div class="drawer-body">
        <div class="platform-notes">
          <div class="warning">
            <div>Creating native applications for specific platforms is discouraged. In most cases, Plain HTML or Zip will have numerous advantages:</div>
            <ul>
              <li>Can be run directly from a website on any platform, even phones</li>
              <li>Users are significantly less likely to be suspicious of a virus</li>
              <li>Significantly smaller file size</li>
              <li>Can still be downloaded locally and run offline</li>
            </ul>
            <div>If you don't truly need to make a self-contained application for each platform (we understand there are some cases where this is necessary), we recommend you don't.</div>
          </div>

          {#if $options.target.includes('win')}
            <div>
              <h2>Windows</h2>
              <p>All Windows applications generated by this site are unsigned, so users will see SmartScreen warnings when they try to run it for the first time. They can bypass these warnings by pressing "More info" then "Run anyways".</p>
              <p>To change the icon of the executable file or create an installer program, download and run <a href="https://github.com/TurboWarp/packager-extras/releases">TurboWarp Packager Extras</a> and select the output of this website.</p>
            </div>
          {:else if $options.target.includes('mac')}
            <div>
              <h2>macOS</h2>
              <p>Due to Apple policy, packaging for their platforms is troublesome. You either have to:</p>
              <ul>
                <li>Instruct users to ignore scary Gatekeeper warnings by opening Finder > Navigating to the application > Right click > Open > Open. This website generates applications that require this workaround.</li>
                <li>Or pay Apple $100/year for a developer account to sign and notarize the app (very involved process; reach out in feedback for more information)</li>
              </ul>
            </div>
          {:else if $options.target.includes('linux')}
            <div>
              <h2>Linux</h2>
              <p>Linux support is still experimental.</p>
            </div>
          {/if}

          {#if $options.target.includes('electron')}
            <div>
              <h2>Electron</h2>
              <p>The Electron environment works by embedding a copy of Chromium (the open source part of Google Chrome) along with your project, which means the app will be very large.</p>

              {#if $options.target.includes('win')}
                {#if $options.target.includes('32')}
                  <p>Note: You have selected the 32-bit or 64-bit mode. This maximizes device compatibility but limits the amount of memory the app can use. If you encounter crashes, try going into "Other environments" and using the 64-bit only mode instead.</p>
                {/if}
              {:else if $options.target.includes('mac')}
                <p>On macOS, the app will run natively on both Intel Silicon and Apple Silicon Macs.</p>
              {:else if $options.target.includes('linux')}
                <p>On Linux, the application can be started by running <code>start.sh</code></p>
              {/if}
            </div>
          {:else if $options.target.includes('nwjs')}
            <div>
              <h2>NW.js</h2>
              <p>The NW.js environment works by embedding a copy of Chromium (the open source part of Google Chrome) along with your project, which means the app will be very large.</p>
              <p>For further help and steps, see <a href="https://docs.nwjs.io/en/latest/For%20Users/Package%20and%20Distribute/#linux">NW.js Documentation</a>.</p>
              {#if $options.target.includes('mac')}
                <p>On macOS, the app will run using Rosetta on Apple Silicon Macs.</p>
              {/if}
            </div>
          {:else if $options.target.includes('webview-mac')}
            <div>
              <h2>WKWebView</h2>
              <p>WKWebView is the preferred way to package for macOS. It will be hundreds of MB smaller than the other macOS-specific environments and typically run the fastest.</p>
              <p>The app will run natively on both Intel and Apple silicon Macs running macOS 10.13 or later.</p>
              <p>Note that:</p>
              <ul>
                <li>Video sensing and loudness blocks will only work in macOS 12 or later.</li>
                <li>Pointer lock will not work.</li>
                <li>Extremely large projects might not work properly.</li>
              </ul>
              <p>Use the "Electron macOS Application" (inside Other environments) or "Plain HTML" environments instead if you encounter these issues.</p>
            </div>
          {/if}
        </div>
      </div>
    </aside>
  </div>
{/if}
