<script>
  export let progress = 0;
  export let text = '';
</script>

<style>
  .progress {
    display: flex;
    align-items: center;
    flex-direction: column;
    gap: var(--sky-space-1);
  }
  .bar-outer {
    width: 220px;
    height: 8px;
    border: 0;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-surface-muted);
    overflow: hidden;
  }
  .bar-inner {
    height: 100%;
    width: 0;
    border-radius: var(--sky-radius-pill);
    background-color: var(--sky-accent);
    transition: width var(--sky-transition);
  }
  .text {
    font-size: var(--sky-font-size-sm);
    color: var(--sky-text-muted);
  }
</style>

<div class="progress">
  <div class="bar-outer">
    <div
      class="bar-inner"
      style:width={`${progress * 100}%`}
    ></div>
  </div>
  <div class="text">
    {text}
  </div>
</div>
