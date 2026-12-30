import P4 from './P4.svelte';
import initEditorSync from './editor-sync';
import serviceWorker from '!!file-loader?name=sw.js!./sw.js';

// 在挂载页面前先把编辑器传入的主题/语言写入 store，避免闪烁。
initEditorSync();

const app = new P4({
  target: document.getElementById('app')
});

document.body.setAttribute('p4-loaded', '');

if (process.env.ENABLE_SERVICE_WORKER && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(serviceWorker)
      .then(() => {
        console.log('SW registered');
      }).catch((error) => {
        console.log('SW error', error);
      });
  });
}
