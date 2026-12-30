<script>
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  export let summary = '';
  export let initiallyOpen = false;

  let open = initiallyOpen;
</script>

<div class="collapsible" class:is-open={open}>
  <button
    type="button"
    class="head"
    aria-expanded={open}
    on:click={() => (open = !open)}
  >
    <span class="label">{summary}</span>
    <svg class="chevron" viewBox="0 0 12 8" aria-hidden="true">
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

  {#if open}
    <div
      class="body"
      transition:slide={{ duration: 240, easing: cubicOut }}
    >
      <div class="body-inner">
        <slot />
      </div>
    </div>
  {/if}
</div>

<style>
  .collapsible {
    margin: 12px 0;
    border: 1px solid var(--sky-border);
    border-radius: var(--sky-radius-md);
    background-color: var(--sky-surface-muted);
    overflow: hidden;
    transition: border-color var(--sky-transition);
  }
  .collapsible.is-open {
    border-color: var(--sky-border-strong);
    background-color: var(--sky-surface);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 46px;
    padding: 0 var(--sky-space-4);
    box-sizing: border-box;
    border: none;
    border-radius: var(--sky-radius-md);
    background: transparent;
    color: var(--sky-text);
    font-family: inherit;
    font-size: 15px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--sky-transition), color var(--sky-transition);
  }
  .head:hover {
    background-color: var(--sky-surface);
    color: var(--sky-accent);
  }
  .collapsible.is-open .head:hover {
    background-color: var(--sky-accent-soft);
  }
  .head:active {
    transform: translateY(0.5px);
  }
  .head:focus-visible {
    outline: 2px solid var(--sky-accent);
    outline-offset: -2px;
  }
  .label {
    flex: 1 1 auto;
    min-width: 0;
  }
  .chevron {
    flex: 0 0 auto;
    width: 12px;
    height: 8px;
    color: var(--sky-text-muted);
    transform: rotate(-90deg);
    transition: transform 240ms cubic-bezier(0.33, 1, 0.68, 1), color var(--sky-transition);
  }
  .collapsible.is-open .chevron {
    transform: rotate(0deg);
    color: var(--sky-accent);
  }
  .head:hover .chevron {
    color: var(--sky-accent);
  }
  .body-inner {
    padding: var(--sky-space-3) var(--sky-space-4) var(--sky-space-4);
  }
  .body-inner :global(> :first-child) {
    margin-top: 0;
  }
  .body-inner :global(> :last-child) {
    margin-bottom: 0;
  }
</style>
