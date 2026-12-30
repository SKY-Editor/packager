<script>
  import {_} from '../locales/';
  import {isStandalone} from './environment';
  import {
    FEEDBACK_PRIMARY,
    SOURCE_CODE,
    PRIVACY_POLICY,
    DONATE
  } from '../packager/brand';
</script>

<div class="site-footer">
  <div>
    {#if PRIVACY_POLICY && !isStandalone}
      <a href={PRIVACY_POLICY}>{$_('p4.privacy')}</a>
      <span class="sep"> · </span>
    {/if}
    <a href={FEEDBACK_PRIMARY.link}>{$_('p4.feedback')}</a>
    {#if SOURCE_CODE}
      <span class="sep"> · </span>
      <a href={SOURCE_CODE}>{$_('p4.sourceCode')}</a>
    {/if}
    {#if DONATE}
      <!-- Donation link needs to be wrapped in another element so we can hide it in the Mac App Store -->
      <span class="donate-link">
        <span class="sep"> · </span>
        <a href={DONATE}>{$_('p4.donate')}</a>
      </span>
    {/if}
  </div>
  <div>
    <a href="https://docs.turbowarp.org/packager">{$_('p4.documentation')}</a>
  </div>
</div>

<style>
  .site-footer {
    text-align: center;
    font-size: 11px;
    line-height: 1.55;
    color: var(--sky-text-muted);
  }
  .site-footer > div {
    margin-top: 3px;
  }
  .site-footer a {
    color: var(--sky-text-muted);
    padding: 2px 3px;
    border-radius: var(--sky-radius-sm);
    transition: color var(--sky-transition), background-color var(--sky-transition);
  }
  .site-footer a:hover {
    color: var(--sky-accent);
    background-color: var(--sky-accent-soft);
    text-decoration: none;
  }
  .sep {
    color: var(--sky-border-strong);
  }
</style>