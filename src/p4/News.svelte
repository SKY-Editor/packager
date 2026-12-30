<script>
  import Section from './Section.svelte';
  const color = 'var(--sky-accent)';
</script>

<style>
  .badge-row {
    margin: 0 0 var(--sky-space-2);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 10px;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-badge-bg, var(--sky-accent));
    color: var(--sky-on-accent, #ffffff);
    font-size: var(--sky-font-size-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .news-text {
    margin: 0;
    color: var(--sky-text);
    font-size: var(--sky-font-size-sm);
    line-height: var(--sky-leading);
  }
</style>

<Section>
  <div lang="en">
    <p class="badge-row">
      <span class="badge" style="--sky-badge-bg: {color}">New!</span>
    </p>
    <p class="news-text">
      Infinite clones is now actually infinite instead of being limited to 9,999,999,999 (though you may encounter significant practical limitations long before reaching that limit).
    </p>
  </div>
</Section>
