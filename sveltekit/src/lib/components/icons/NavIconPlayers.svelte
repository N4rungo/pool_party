<script>
  /** @type {{ [key: string]: any }} */
  let { ...rest } = $props();
</script>

<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" {...rest}>
  <!-- Back person (right, slightly transparent) -->
  <circle cx="15.5" cy="7.5" r="3" opacity="0.6" />
  <path d="M10.5 22 Q10.5 14.5 15.5 14.5 Q20.5 14.5 20.5 22 Z" opacity="0.6" />
  <!-- Front person (left) -->
  <circle cx="8.5" cy="8.5" r="3.6" />
  <path d="M1.5 22 Q1.5 14 8.5 14 Q15.5 14 15.5 22 Z" />
</svg>
