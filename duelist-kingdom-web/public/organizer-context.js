// Preferências e filas independentes da loja e do espaço pessoal anterior.
(() => {
  if (window.AVALON_SPACE !== 'organizer') return;
  const storage = window.avalonStorage;
  window.avalonStorage = {
    getItem: (key) =>
      key === 'kingdom-store' ? null : storage.getItem('organizer:' + key),
    setItem: (key, value) => {
      if (key !== 'kingdom-store') storage.setItem('organizer:' + key, value);
    },
    removeItem: (key) => {
      if (key !== 'kingdom-store') storage.removeItem('organizer:' + key);
    },
  };
})();
