<script>
  /** @type {{ [key: string]: any }} */
  let { ...rest } = $props();
</script>

<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" {...rest}>
  <!-- 3 bars (short → tall, left → right) -->
  <rect x="1" y="15" width="5" height="7" rx="1" />
  <rect x="9" y="10" width="5" height="12" rx="1" />
  <rect x="17" y="5" width="5" height="17" rx="1" />
  <!-- Baseline -->
  <rect x="0.5" y="22" width="23" height="1.5" rx="0.75" />
  <!-- Trend line -->
  <path
    d="M3.5 16.5 L20 5.5"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    fill="none"
  />
  <!-- Arrowhead (filled triangle pointing top-right) -->
  <polygon points="20,5.5 16.5,6.5 19.5,9.5" />
</svg>
