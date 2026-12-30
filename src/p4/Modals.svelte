<script>
  import Button from './Button.svelte';
  import {CannotAccessProjectError, OutdatedPackagerError, UnknownNetworkError, UserError} from '../common/errors';
  import {error} from './stores';
  import {FEEDBACK_PRIMARY} from '../packager/brand';
  import {_} from '../locales/';
  import ComplexMessage from './ComplexMessage.svelte';

  export let modalVisible;
  let modalElement;
  let initiallyFocusedElement;

  const getAllFocusableElements = () => Array.from(document.querySelectorAll('a, button, input, select, summary, textarea'))
    .filter((i) => !modalElement || !modalElement.contains(i));

  $: {
    modalVisible = !!$error;
    if ($error) {
      console.error($error);
      document.body.setAttribute('p4-modal-visible', '');
      initiallyFocusedElement = document.activeElement;
      getAllFocusableElements().forEach((i) => {
        i.setAttribute('p4-old-tabIndex', i.tabIndex);
        i.tabIndex = -1;
      });
    } else {
      document.body.removeAttribute('p4-modal-visible');
      getAllFocusableElements().forEach((i) => {
        if (i.hasAttribute('p4-old-tabIndex')) {
          i.tabIndex = i.getAttribute('p4-old-tabIndex');
          i.removeAttribute('p4-old-tabIndex');
        }
      });
      if (initiallyFocusedElement) {
        initiallyFocusedElement.focus();
      }
    }
  }

  $: if (modalElement) {
    const button = modalElement.querySelector('.modal-actions button') || modalElement.querySelector('button');
    if (button) {
      button.focus();
    }
  }

  const closeModal = () => {
    $error = null;
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      closeModal();
    }
  };

  const refresh = () => location.reload();
</script>

<style>
  :global([p4-modal-visible]) {
    overflow: hidden;
  }
  .modal {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--sky-space-4);
    box-sizing: border-box;
    background-color: rgba(15, 18, 22, 0.48);
    word-break: break-word;
  }
  :global([theme="dark"]) .modal {
    background-color: rgba(0, 0, 0, 0.64);
  }
  .modal-card {
    width: 100%;
    max-width: 440px;
    max-height: calc(100vh - 32px);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-xl);
    background-color: var(--sky-surface);
    color: var(--sky-text);
    box-shadow: var(--sky-shadow-md);
    overflow: hidden;
  }
  :global([theme="dark"]) .modal-card {
    box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55);
  }
  .modal-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--sky-space-3);
    padding: 20px 18px 14px 22px;
  }
  .modal-icon {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text-muted);
  }
  .modal-title {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    color: var(--sky-text);
    font-size: var(--sky-font-size-lg);
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: 0.01em;
  }
  .modal-close {
    flex: 0 0 auto;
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
  .modal-close:hover {
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
  }
  .modal-close:active {
    background-color: var(--sky-border);
  }
  .modal-close:focus-visible {
    outline: none;
    border-color: var(--sky-accent);
    box-shadow: 0 0 0 3px var(--sky-accent-soft);
  }
  .modal-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 24px 4px;
  }
  .modal-body::-webkit-scrollbar {
    width: 8px;
  }
  .modal-body::-webkit-scrollbar-track {
    background: transparent;
  }
  .modal-body::-webkit-scrollbar-thumb {
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-border-strong);
  }
  .modal-message {
    margin: 0;
    color: var(--sky-text);
    font-size: var(--sky-font-size-base);
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
  .modal-text {
    margin: 10px 0 0;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
    overflow-wrap: anywhere;
  }
  .modal-detail {
    margin: 0;
    padding: 12px 14px;
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    color: var(--sky-text);
    font-size: var(--sky-font-size-sm);
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 200px;
    overflow-y: auto;
  }
  .modal-message + .modal-detail {
    margin-top: 12px;
  }
  .technical {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: var(--sky-font-size-xs);
  }
  .modal-actions {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--sky-space-2);
    padding: 16px 24px 22px;
  }
  .modal-link,
  .modal-link:hover {
    text-decoration: none;
  }
  @media (max-width: 480px) {
    .modal-header {
      padding: 18px 14px 12px 18px;
    }
    .modal-body {
      padding: 0 18px 4px;
    }
    .modal-actions {
      padding: 14px 18px 18px;
    }
  }
</style>

<svelte:window on:keydown={onKeyDown} />

{#if modalVisible}
  <!-- All prompts can be closed using buttons in the modal, so we can ignore this warning -->
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="modal" on:click|self={closeModal} bind:this={modalElement}>
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="error-modal-title">
      <header class="modal-header">
        <span class="modal-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5" />
            <path d="M12 16.5h.01" />
          </svg>
        </span>
        <h2 id="error-modal-title" class="modal-title">{$_('p4.error')}</h2>
        <button type="button" class="modal-close" aria-label={$_('p4.close')} on:click={closeModal}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      {#if $error instanceof UserError}
        <div class="modal-body">
          <p class="modal-message">{$error.message}</p>
        </div>
        <footer class="modal-actions">
          <Button on:click={closeModal} text={$_('p4.close')} />
        </footer>
      {:else if $error instanceof UnknownNetworkError}
        <div class="modal-body">
          <p class="modal-message">
            <ComplexMessage
              message={$_('p4.networkError')}
              values={{
                url: {
                  text: $error.url,
                  href: $error.url,
                  newTab: true
                }
              }}
            />
          </p>
        </div>
        <footer class="modal-actions">
          <Button on:click={closeModal} text={$_('p4.close')} />
        </footer>
      {:else if $error instanceof OutdatedPackagerError}
        <div class="modal-body">
          <p class="modal-message">{$_('p4.outdated')}</p>
          <p class="modal-detail technical">{$error}</p>
        </div>
        <footer class="modal-actions">
          <Button secondary on:click={closeModal} text={$_('p4.close')} />
          <Button on:click={refresh} text={$_('p4.refresh')} />
        </footer>
      {:else if $error instanceof CannotAccessProjectError}
        <div class="modal-body">
          <p class="modal-message">{$_('p4.cannotAccessProject')}</p>
          <p class="modal-text">{$_('select.unsharedProjects')}</p>
          <p class="modal-text">
            <ComplexMessage
              message={$_('select.unsharedProjectsMore')}
              values={{
                link: {
                  text: 'https://docs.turbowarp.org/unshared-projects',
                  href: 'https://docs.turbowarp.org/unshared-projects',
                  newTab: true
                }
              }}
            />
          </p>
          <p class="modal-text">{$_('p4.cannotAccessProjectCaching')}</p>
        </div>
        <footer class="modal-actions">
          <Button on:click={closeModal} text={$_('p4.close')} />
        </footer>
      {:else}
        <div class="modal-body">
          <p class="modal-detail">{$_('p4.errorMessage').replace('{error}', $error)}</p>
        </div>
        <footer class="modal-actions">
          <a class="sky-btn sky-btn--secondary modal-link" href={FEEDBACK_PRIMARY.link}>{$_('p4.reportBug')}</a>
          <Button on:click={closeModal} text={$_('p4.close')} />
        </footer>
      {/if}
    </div>
  </div>
{/if}