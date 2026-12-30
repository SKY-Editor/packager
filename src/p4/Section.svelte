<script>
  import ResetButton from './ResetButton.svelte';

  export let caption = false;
  export let center = false;
  export let modal = false;
  export let reset;
</script>

<style>
  .card {
    max-width: var(--sky-content-width);
    margin: var(--sky-space-5) auto;
    padding: var(--sky-space-6);
    box-sizing: border-box;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-lg);
    background-color: var(--sky-surface);
    box-shadow: var(--sky-shadow-xs);
    transition: box-shadow var(--sky-transition), border-color var(--sky-transition);
  }
  .card:hover {
    box-shadow: var(--sky-shadow-sm);
  }
  .caption {
    background-color: var(--sky-surface-muted);
    border-style: dashed;
    padding: var(--sky-space-4) var(--sky-space-5);
    color: var(--sky-text-muted);
    font-size: var(--sky-font-size-sm);
  }
  .caption:hover {
    box-shadow: none;
  }
  .modal {
    width: 100%;
    max-width: 400px;
    margin: 0 var(--sky-space-2);
  }
  .center {
    min-height: 40px;
    display: flex;
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .reset {
    float: right;
  }
</style>

<div
  class="card"
  class:caption
  class:modal
  class:center={caption || center}
>
  {#if reset}
    <div class="reset">
      <ResetButton on:click={reset} />
    </div>
  {/if}
  <slot></slot>
</div>
