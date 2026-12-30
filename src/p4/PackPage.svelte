<script>
  import ResetButton from './ResetButton.svelte';

  export let title = '';
  export let description = '';
  export let reset = null;
</script>

<style>
  .pack-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-height: 440px;
    min-height: max(440px, 100%);
    padding: 20px 24px;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-lg);
    background-color: var(--sky-surface);
    box-shadow: var(--sky-shadow-xs);
    transition: box-shadow var(--sky-transition), border-color var(--sky-transition);
  }
  .pack-card:hover {
    box-shadow: var(--sky-shadow-sm);
  }
  .page-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--sky-space-4);
    margin: 0 0 14px;
    padding: 0 0 12px;
    border-bottom: 1px solid var(--sky-border);
  }
  .page-heading {
    min-width: 0;
  }
  .page-title {
    margin: 0;
    color: var(--sky-text);
    font-size: var(--sky-font-size-lg);
    font-weight: 700;
    line-height: 1.35;
  }
  .page-description {
    margin: 4px 0 0;
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
    line-height: 1.5;
  }
  .reset {
    flex: 0 0 auto;
    margin-top: -2px;
  }
  .page-body {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
</style>

<div class="pack-card">
  <header class="page-header">
    <div class="page-heading">
      <h2 class="page-title">{title}</h2>
      {#if description}
        <p class="page-description">{description}</p>
      {/if}
    </div>
    {#if reset}
      <div class="reset">
        <ResetButton on:click={reset} />
      </div>
    {/if}
  </header>
  <div class="page-body">
    <slot></slot>
  </div>
</div>