'use strict';
// Guarda os dados na internet, no banco do dono do app. O app continua abrindo sem internet:
// tudo é salvo primeiro no aparelho e enviado assim que der.
const CHAVE_N = 'controle-financeiro-nuvem';
let N = { sessao: null, versao: 0, base: null, falta: false };
let nuvemMsg = '';
const temNuvem = () => !!NUVEM.url;
const logado = () => temNuvem() && !!N.sessao;
function lerN() { try { const o = JSON.parse(localStorage.getItem(CHAVE_N)); if (o) N = { ...N, ...o }; } catch (e) {} }
function gravarN() { try { localStorage.setItem(CHAVE_N, JSON.stringify(N)); } catch (e) {} }
class SemLogin extends Error {}

async function pedir(caminho, op = {}) {
  const r = await fetch(NUVEM.url + caminho, { cache: 'no-store', ...op, signal: AbortSignal.timeout?.(20000), headers: { apikey: NUVEM.chave, 'Content-Type': 'application/json', ...op.headers } });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
  return { ok: r.ok, st: r.status, j };
}
const guardaSessao = j => { N.sessao = { a: j.access_token, r: j.refresh_token, ate: Date.now() + (j.expires_in - 90) * 1000, dono: j.user.id, email: j.user.email }; gravarN(); };
// Renova o login. A trava evita que duas abas renovem ao mesmo tempo.
async function renovar(velho) {
  const faz = async () => {
    lerN();
    if (!N.sessao) throw new SemLogin();
    if (N.sessao.a !== velho) return;
    const r = await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: N.sessao.r }) });
    if (r.ok) return guardaSessao(r.j);
    if (r.st === 400 || r.st === 401 || r.st === 403) { N.sessao = null; gravarN(); throw new SemLogin(); }
    throw new Error('renovar ' + r.st);
  };
  return navigator.locks ? navigator.locks.request('financeiro-login', faz) : faz();
}
const banco = (caminho, op) => comLogin('/rest/v1/financeiro' + caminho, op);
async function comLogin(caminho, op = {}) {
  for (let i = 0; ; i++) {
    if (!N.sessao) throw new SemLogin();
    if (Date.now() > N.sessao.ate) await renovar(N.sessao.a);
    const a = N.sessao.a, r = await pedir(caminho, { ...op, headers: { Authorization: 'Bearer ' + a, ...op.headers } });
    if (r.st === 401 && i === 0) { await renovar(a); continue; }
    return r;
  }
}

/* ---------- juntar o que mudou aqui com o que mudou em outro aparelho ---------- */
const jt = x => JSON.stringify(x ?? null);
// Mesma ordem de campos dos dois lados, para poder comparar.
function arrumar(o) { const r = conferir(JSON.parse(JSON.stringify(o))); r.limites = Object.fromEntries(Object.entries(r.limites).sort(([a], [b]) => a < b ? -1 : 1)); return r; }
function juntarLista(b, l, r) {
  const mapa = x => new Map(x.map(i => [i.id, i])), B = b && mapa(b), L = mapa(l), R = mapa(r), out = [];
  for (const id of new Set([...R.keys(), ...L.keys()])) {
    const x = L.get(id), y = R.get(id), z = B?.get(id);
    if (x && y) out.push(!B ? (x.pagoEm && !y.pagoEm ? x : y) : jt(x) === jt(z) ? y : x);
    else if (x) { if (!z || jt(x) !== jt(z)) out.push(x); }
    else if (!z || jt(y) !== jt(z)) out.push(y);
  }
  return out;
}
function juntar3(b, l, r) {
  const o = { ...r }, vale = (...ks) => { for (const k of ks) o[k] = (b ? ks.some(k => jt(l[k]) !== jt(b[k])) : r[k] == null) ? l[k] : r[k]; };
  vale('saldoInicial', 'saldoData'); vale('meta'); vale('backup');
  o.limites = {};
  for (const k of new Set([...Object.keys(r.limites), ...Object.keys(l.limites)])) {
    const v = b ? (l.limites[k] !== b.limites[k] ? l.limites[k] : r.limites[k]) : r.limites[k] ?? l.limites[k];
    if (v) o.limites[k] = v;
  }
  o.guardado = juntarLista(b?.guardado, l.guardado, r.guardado);
  o.cartoes = juntarLista(b?.cartoes, l.cartoes, r.cartoes);
  o.series = juntarLista(b?.series, l.series, r.series);
  o.cats = { s: juntarLista(b?.cats.s, l.cats.s, r.cats.s), e: juntarLista(b?.cats.e, l.cats.e, r.cats.e) };
  // A mesma conta fixa do mesmo mês não pode aparecer duas vezes; fica a que já foi paga.
  const vistos = new Map();
  o.itens = juntarLista(b?.itens, l.itens, r.itens);
  for (const i of o.itens) if (i.serie) { const k = i.serie + mesDe(i.data), j = vistos.get(k); if (!j || (i.pagoEm && !j.pagoEm)) vistos.set(k, i); }
  o.itens = o.itens.filter(i => !i.serie || vistos.get(i.serie + mesDe(i.data)) === i);
  return o;
}

/* ---------- enviar e buscar ---------- */
let rodando = null, outraVez = false, relogio = 0;
function mudouAqui() { if (!temNuvem()) return; if (!N.falta) { N.falta = true; gravarN(); } if (logado()) { clearTimeout(relogio); relogio = setTimeout(sincronizar, 900); } }
function sincronizar() {
  if (!logado()) return Promise.resolve(false);
  if (rodando) { outraVez = true; return rodando; }
  return rodando = (async () => {
    try { do { outraVez = false; await umaVez(); } while (outraVez); nuvemMsg = ''; return true; }
    catch (e) {
      nuvemMsg = e instanceof SemLogin ? 'entrar' : e.message === 'dados' ? 'dados' : 'rede';
      if (e instanceof SemLogin && !folha.open) desenhar();
      return false;
    } finally { rodando = null; mostrarEstado(); }
  })();
}
async function umaVez() {
  for (let i = 0; i < 5; i++) {
    const r = await banco('?select=dados,versao&dono=eq.' + N.sessao.dono);
    if (!r.ok || !Array.isArray(r.j)) throw new Error('ler ' + r.st);
    if (!r.j.length) {
      if (!S.iniciado) return;
      const aqui = arrumar(S), g = await banco('?select=versao', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ dados: aqui }) });
      if (g.st === 409) continue;
      if (!g.ok) throw new Error('criar ' + g.st);
      return anotar(aqui, g.j[0].versao);
    }
    let la; try { la = arrumar(r.j[0].dados); } catch (e) { throw new Error('dados'); }
    const v = r.j[0].versao;
    if (!S.iniciado) trocarS(la);
    else if (v !== N.versao || !N.base) { const eu = arrumar(S), n = juntar3(N.base && arrumar(N.base), eu, la); if (jt(n) !== jt(eu)) trocarS(n); }
    const aqui = arrumar(S);
    if (jt(aqui) === jt(la)) return anotar(la, v);
    const g = await banco(`?select=versao&dono=eq.${N.sessao.dono}&versao=eq.${v}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ dados: aqui }) });
    if (!g.ok) throw new Error('gravar ' + g.st);
    if (!g.j.length) { anotar(la, v); continue; } // outro aparelho gravou antes: junta de novo
    return anotar(aqui, g.j[0].versao);
  }
  throw new Error('disputa');
}
function anotar(base, versao) { N.base = base; N.versao = versao; N.falta = S.iniciado && jt(arrumar(S)) !== jt(base); N.hora = Date.now(); gravarN(); if (N.falta) outraVez = true; }
function trocarS(n) {
  S = n; localStorage.setItem(CHAVE, JSON.stringify(S));
  $('#aviso').replaceChildren(); $('#aviso').classList.remove('on'); // um "Desfazer" antigo apagaria o que chegou agora
  desenhar();
}

/* ---------- telas ---------- */
const estadoNuvem = () => !logado() ? 'Você não entrou. O que lançar fica só neste aparelho.' : nuvemMsg === 'dados' ? 'Não consegui ler os dados da internet. Nada foi trocado.' : nuvemMsg === 'rede' || (N.falta && !navigator.onLine) ? 'Sem conexão. O que você lançar fica guardado aqui e vai sozinho depois.' : N.falta ? 'Salvando...' : 'Tudo salvo na internet.';
function mostrarEstado() { const e = $('#estado'); if (e) e.textContent = estadoNuvem(); }
const avisoNuvem = () => temNuvem() && !logado() ? `<button class="alerta" data-a="entrar"><span>Entre para salvar tudo na internet</span>${I.dir}</button>` : '';
function blocoNuvem() {
  if (!temNuvem()) return '';
  return `<section><h2>Salvar na internet</h2>${logado() ? `<p class="sub">Você entrou com ${esc(N.sessao.email)}</p>` : ''}<p id="estado" class="sub" style="margin:4px 0 10px">${estadoNuvem()}</p>
    ${logado() ? '<button class="sec" data-a="sair">Sair deste aparelho</button>' : '<button class="pri" data-a="entrar">Entrar</button>'}</section>`;
}
function abrirEntrar() {
  abrir(`<form data-f="entrar" novalidate><h2 style="font-size:1.35rem;margin:8px 0 0">Entrar</h2><p class="sub">Entre uma vez e tudo fica salvo na internet, mesmo se trocar de celular.</p>
    <label class="c"><span>E-mail</span><input id="em" type="email" inputmode="email" autocomplete="username" autocapitalize="none" value="${esc(N.sessao?.email || '')}"></label>
    <label class="c"><span>Senha</span><input id="se" type="password" autocomplete="current-password"></label>
    <button class="pri">Entrar</button><button type="button" class="sec" data-a="fechar">Agora não</button></form>`);
}
async function entrar(f, email, senha) {
  const b = f.querySelector('.pri');
  if (!email || !senha) return avisarNaFolha(f, 'Coloque o e-mail e a senha.');
  b.disabled = true; b.textContent = 'Entrando...';
  let m = '';
  try {
    const r = await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: senha }) });
    if (r.ok) {
      if (N.dono !== r.j.user.id) { N.base = null; N.versao = 0; }
      N.dono = r.j.user.id; guardaSessao(r.j);
      if (rodando) await rodando;
      const foi = await sincronizar();
      navigator.storage?.persist?.(); desenhar(); fechar();
      return avisar(foi ? 'Pronto, você entrou' : 'Você entrou, mas ainda não consegui buscar os dados');
    }
    m = r.st === 429 ? 'Muitas tentativas. Espere um pouco e tente de novo.' : r.st >= 500 ? 'O serviço está fora do ar. Tente daqui a pouco.' : 'E-mail ou senha errados.';
  } catch (e) { m = 'Sem internet. Tente de novo.'; }
  b.disabled = false; b.textContent = 'Entrar'; avisarNaFolha(f, m);
}
async function sair() {
  clearTimeout(relogio);
  if (N.falta && !await sincronizar()) { fechar(); return avisar('Sem conexão. Espere salvar na internet antes de sair.'); }
  await desligarAvisos(true);
  const a = N.sessao?.a;
  pedir('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: 'Bearer ' + a } }).catch(() => {});
  localStorage.removeItem(CHAVE); localStorage.removeItem(CHAVE_N);
  N = { sessao: null, versao: 0, base: null, falta: false }; S = vazio();
  desenhar(); abrirEntrar();
}
function iniciarNuvem() {
  if (!temNuvem()) return false;
  addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); else if (N.falta) { clearTimeout(relogio); sincronizar(); } });
  addEventListener('storage', e => { if (e.key === CHAVE_N) lerN(); });
  if (logado()) { conferirAvisos(); sincronizar().then(() => { if (!S.iniciado && !folha.open) abrirSaldo(true); }); return true; }
  return false;
}

/* ---------- avisos de vencimento ---------- */
const podeAvisar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const TAB_AV = '/rest/v1/financeiro_avisos';
const convite = () => logado() && podeAvisar() && !N.avisos && Notification.permission !== 'denied' ? `<button class="alerta" data-a="ligaravisos"><span>Ligue os avisos de vencimento</span>${I.dir}</button>` : '';
function blocoAvisos() {
  if (!logado()) return '';
  const t = !podeAvisar() ? 'Abra o app pelo ícone instalado no celular para poder ligar os avisos.' : Notification.permission === 'denied' ? 'As notificações deste app estão bloqueadas no celular. Libere nas configurações do celular e volte aqui.' : N.avisos ? 'Ligados. Você recebe às 8h da manhã, um dia antes e no dia do vencimento, e no domingo às 15h para baixar o relatório da semana.' : 'Receba um aviso um dia antes e outro no dia do vencimento.';
  const b = !podeAvisar() || Notification.permission === 'denied' ? '' : N.avisos ? '<div style="display:grid;gap:10px"><button class="sec" data-a="testaraviso">Mandar um teste</button><button class="sec" data-a="desligaravisos">Desligar avisos</button></div>' : '<button class="pri" data-a="ligaravisos">Ligar avisos</button>';
  return `<section><h2>Avisos de vencimento</h2><p class="sub" style="margin-bottom:10px">${t}</p>${b}</section>`;
}
const chaveBytes = c => Uint8Array.from(atob(c.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
async function inscrever() {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, n) => setTimeout(() => n(new Error('sw')), 10000))]);
  let s = await reg.pushManager.getSubscription();
  if (!s) {
    const k = await pedir('/functions/v1/avisos');
    if (!k.ok) throw new Error('chave');
    s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(k.j.publica) });
  }
  const j = s.toJSON(), r = await comLogin(TAB_AV, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }) });
  if (!r.ok && r.st !== 409) throw new Error('guardar ' + r.st); // 409: este aparelho já estava guardado
  N.avisos = j.endpoint; gravarN();
}
let ligando = false;
async function ligarAvisos() {
  if (ligando) return; ligando = true;
  try {
    if (await Notification.requestPermission() !== 'granted') { fechar(); desenhar(); return avisar('Você não deixou o app mandar avisos.'); }
    await inscrever(); fechar(); desenhar(); await testarAviso();
  } catch (e) { fechar(); avisar('Não consegui ligar os avisos. Confira a internet e tente de novo.'); }
  finally { ligando = false; }
}
async function testarAviso() {
  let ok = false;
  try { const r = await comLogin('/functions/v1/avisos', { method: 'POST', body: '{"teste":true}' }); ok = r.ok && r.j.enviados > 0; } catch (e) {}
  avisar(ok ? 'Avisos ligados. Mandei um teste para o seu celular' : 'O teste não saiu. Tente de novo daqui a pouco');
}
async function desligarAvisos(quieto) {
  if (!N.avisos) return;
  try {
    await comLogin(TAB_AV + '?endpoint=eq.' + encodeURIComponent(N.avisos), { method: 'DELETE' });
    await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();
    N.avisos = null; gravarN();
  } catch (e) { if (quieto !== true) avisar('Não consegui desligar. Confira a internet.'); return; }
  if (quieto !== true) { fechar(); desenhar(); avisar('Avisos desligados'); }
}
// O celular às vezes troca o registro dos avisos sozinho: confere ao abrir.
async function conferirAvisos() {
  if (!N.avisos || !podeAvisar() || Notification.permission !== 'granted') return;
  try { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (!s || s.endpoint !== N.avisos) await inscrever(); } catch (e) {}
}
