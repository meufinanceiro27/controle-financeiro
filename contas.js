// Porta de entrada do link com as contas. Tira do aparelho a primeira versão do app, que não entende o link.
(async () => {
  try { await caches.delete('financeiro-v1'); } catch (e) {}
  location.replace('./' + location.hash);
})();
