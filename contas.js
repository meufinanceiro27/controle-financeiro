// Porta de entrada do link com as contas. Tira do aparelho a versão guardada, que pode não entender o link.
(async () => {
  try { for (const k of await caches.keys()) if (k.startsWith('financeiro-')) await caches.delete(k); } catch (e) {}
  location.replace('./' + location.hash);
})();
