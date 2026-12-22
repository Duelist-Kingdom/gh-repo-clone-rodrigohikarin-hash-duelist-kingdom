/*
 * Preferência visual clara ou escura. Este módulo não altera regras de torneio.
 */
/* Apply before styles paint; appearance preferences never touch tournament data. */
(function () {
  const key = 'duel-arena-theme';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let saved = null;
  try {
    saved = localStorage.getItem(key);
  } catch {}
  let manual = saved === 'light' || saved === 'dark';
  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta)
      meta.content =
        document.documentElement.dataset.playerForest === 'true'
          ? theme === 'dark'
            ? '#0f1f17'
            : '#edf5ee'
          : theme === 'dark'
            ? '#161321'
            : '#e9f0f2';
  }
  const preferred = document.documentElement.dataset.defaultTheme;
  apply(
    manual
      ? saved
      : ['light', 'dark'].includes(preferred)
        ? preferred
        : media.matches
          ? 'dark'
          : 'light',
  );
  document.addEventListener('DOMContentLoaded', () => {
    apply(document.documentElement.dataset.theme);
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.addEventListener('click', () => {
        manual = true;
        const theme = button.dataset.themeChoice;
        apply(theme);
        try {
          localStorage.setItem(key, theme);
        } catch {}
      });
    });
  });
  media.addEventListener('change', (event) => {
    if (!manual && !['light', 'dark'].includes(preferred))
      apply(event.matches ? 'dark' : 'light');
  });
})();
