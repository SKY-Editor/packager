<script>
  /*
   * 按钮统一走 design-tokens 的 .sky-btn 令牌：
   * - 主按钮：使用当前主题色（--sky-accent，内嵌时随编辑器实时同步）
   * - secondary / dangerous：使用中性次要按钮样式，不再使用旧的绿 / 橙硬编码色
   */
  export let secondary;
  export let dangerous;
  export let text;
</script>

<style>
  .text {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sky-space-2);
  }
</style>

<button
  class="sky-btn"
  class:sky-btn--secondary={secondary || dangerous}
  on:click
>
  <span class="text">{text}</span>
</button>