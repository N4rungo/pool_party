<script>
  /** @type {{ [key: string]: any }} */
  let { ...rest } = $props();
</script>

<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...rest}>
  <!-- Triangle rack -->
  <path
    d="M12 2.5 L22 20.5 L2 20.5 Z"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
  />
  <!-- Top ball (8-ball) -->
  <circle cx="12" cy="12" r="2.8" fill="currentColor" />
  <!-- Bottom-left ball -->
  <circle cx="8.2" cy="17.2" r="2.1" fill="currentColor" />
  <!-- Bottom-right ball -->
  <circle cx="15.8" cy="17.2" r="2.1" fill="currentColor" />
</svg>
