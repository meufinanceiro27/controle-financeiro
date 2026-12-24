'use strict';
/* Controle Financeiro pessoal. Tudo fica guardado só neste aparelho (localStorage).
   Valores sempre em centavos. "data" = dia da compra; "venc" = dia em que pesa no bolso. */
const CHAVE = 'controle-financeiro-v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/* ---------- datas e dinheiro ---------- */
const p2 = n => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const mesDe = d => d.slice(0, 7);
const somaMes = (m, n) => { const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${p2(t % 12 + 1)}`; };
const ultDia = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
const noDia = (m, dia) => `${m}-${p2(Math.min(dia, ultDia(m)))}`;
const nomeMes = m => MESES[+m.slice(5, 7) - 1];
const mesAno = m => { const n = nomeMes(m); return n[0].toUpperCase() + n.slice(1) + ' ' + m.slice(0, 4); };
const dm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const difDias = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), b.slice(5, 7) - 1, +b.slice(8)) - Date.UTC(+a.slice(0, 4), a.slice(5, 7) - 1, +a.slice(8))) / 864e5);
const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const rs = c => fmt.format(c / 100);
const semRs = c => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(Math.round(c / 100) || 0);
const cent = s => parseInt(String(s).replace(/\D/g, '').slice(0, 11) || '0', 10);

/* ---------- dados ---------- */
const CATS = {
  s: [['mercado', 'Mercado', '🛒'], ['casa', 'Casa e aluguel', '🏠'], ['contas', 'Água, luz e internet', '💡'], ['transporte', 'Transporte', '⛽'],
    ['lanche', 'Lanche e restaurante', '🍔'], ['lazer', 'Lazer', '🎉'], ['faculdade', 'Faculdade', '🎓'], ['cursos', 'Cursos', '📚'],
    ['ferramentas', 'Ferramentas', '🛠️'], ['roupas', 'Roupas', '👕'], ['lojas', 'Lojas', '🛍️'], ['saude', 'Saúde', '💊'],
    ['dividas', 'Dívidas', '🏦'], ['outros', 'Outros', '📦']],
  e: [['salario', 'Salário', '💼'], ['clientes', 'Clientes', '🤝'], ['extra', 'Renda extra', '⭐'], ['outrasent', 'Outras entradas', '💰']]
};
const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Cartão de crédito', loja: 'Crediário da loja', boleto: 'Boleto' };
const vazio = () => ({
  v: 2, iniciado: false, saldoInicial: 0, saldoData: hoje(), cartoes: [], limites: {}, backup: null, meta: null, guardado: [],
  cats: { s: CATS.s.map(([id, n, e]) => ({ id, n, e })), e: CATS.e.map(([id, n, e]) => ({ id, n, e })) }, series: [], itens: []
});
let S = vazio();

// Confere tudo o que vem de fora (backup) antes de aceitar.
function conferir(o) {
  const D = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, M = /^\d{4}-(0[1-9]|1[0-2])$/, ID = /^[\w-]{1,40}$/;
  const ok = (c) => { if (!c) throw new Error('arquivo inválido'); };
  const int = n => Number.isSafeInteger(n);
  ok(o && (o.v === 1 || o.v === 2) && Array.isArray(o.itens) && Array.isArray(o.series) && o.cats);
  const r = vazio();
  r.iniciado = true;
  ok(int(o.saldoInicial) && D.test(o.saldoData)); r.saldoInicial = o.saldoInicial; r.saldoData = o.saldoData;
  // A versão 1 tinha um cartão só.
  r.cartoes = (o.cartoes || (o.cartao ? [{ id: 'principal', n: 'Cartão', ...o.cartao }] : [])).map(({ id, n, fecha, vence }) => { ok(ID.test(id) && [fecha, vence].every(x => int(x) && x >= 1 && x <= 31)); return { id, n: String(n).slice(0, 30) || 'Cartão', fecha, vence }; });
  for (const t of ['s', 'e']) { ok(Array.isArray(o.cats[t]) && o.cats[t].length); r.cats[t] = o.cats[t].map(c => { ok(ID.test(c.id)); return { id: c.id, n: String(c.n).slice(0, 40), e: String(c.e).slice(0, 8) }; }); }
  for (const [k, v] of Object.entries(o.limites || {})) { ok(ID.test(k) && int(v) && v > 0); r.limites[k] = v; }
  if (o.meta) { ok((o.meta.tipo === 'pct' || o.meta.tipo === 'val') && int(o.meta.v) && o.meta.v > 0); r.meta = { tipo: o.meta.tipo, v: o.meta.v }; }
  r.guardado = (o.guardado || []).map(g => { ok(ID.test(g.id) && D.test(g.data) && int(g.v) && g.v); return { id: g.id, data: g.data, v: g.v, fora: !!g.fora }; });
  const base = x => { ok(ID.test(x.id) && (x.t === 's' || x.t === 'e') && ID.test(x.c) && int(x.v) && x.v > 0 && Object.hasOwn(FORMAS, x.f)); return { id: x.id, t: x.t, d: String(x.d ?? '').slice(0, 80), l: String(x.l ?? '').slice(0, 60), c: x.c, v: x.v, f: x.f, ...(x.f === 'credito' && x.k && ID.test(x.k) ? { k: x.k } : {}) }; };
  r.series = o.series.map(x => { ok(int(x.dia) && x.dia >= 1 && x.dia <= 31 && M.test(x.ini) && M.test(x.ate) && (!x.fim || M.test(x.fim))); return { ...base(x), dia: x.dia, ini: x.ini, ate: x.ate, fim: x.fim || null }; });
  r.itens = o.itens.map(x => {
    ok(D.test(x.data) && D.test(x.venc) && (!x.pagoEm || D.test(x.pagoEm)));
    const i = { ...base(x), data: x.data, venc: x.venc, pagoEm: x.pagoEm || null };
    if (x.serie) { ok(ID.test(x.serie)); i.serie = x.serie; }
    if (x.grupo) { ok(ID.test(x.grupo) && int(x.pi) && int(x.pn)); i.grupo = x.grupo; i.pi = x.pi; i.pn = x.pn; }
    return i;
  });
  r.backup = o.backup && D.test(o.backup) ? o.backup : null;
  return r;
}
function carregar() {
  const t = localStorage.getItem(CHAVE);
  if (!t) return;
  try { S = conferir(JSON.parse(t)); }
  catch (e) { localStorage.setItem(CHAVE + '-com-erro-' + Date.now(), t); avisar('Não consegui ler os dados. Guardei uma cópia deles neste aparelho.'); }
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(S)); mudouAqui(); return true; }
  catch (e) { avisar('Não consegui salvar. Veja se o celular está com a memória cheia.'); return false; }
}
// Faz a mudança, salva e oferece desfazer.
function mudar(fn, msg) {
  const antes = JSON.stringify(S);
  fn();
  if (!salvar()) { S = JSON.parse(antes); desenhar(); return false; }
  desenhar();
  if (msg) avisar(msg, () => { S = JSON.parse(antes); salvar(); desenhar(); });
  return true;
}

/* ---------- regras ---------- */
// Dia em que a fatura com esta compra vence.
const cartaoDe = k => S.cartoes.find(c => c.id === k) || S.cartoes[0];
function vencFatura(data, k) {
  const c = cartaoDe(k); if (!c) return data;
  const { fecha, vence } = c;
  let m = mesDe(data);
  if (+data.slice(8) >= Math.min(fecha, ultDia(m))) m = somaMes(m, 1);
  if (vence <= fecha) m = somaMes(m, 1);
  return noDia(m, vence);
}
function vencDe(i) {
  if (i.f !== 'credito' || i.t === 'e' || !S.cartoes.length) return i.data;
  const v = vencFatura(i.data, i.k);
  return i.grupo ? noDia(somaMes(mesDe(v), i.pi - 1), cartaoDe(i.k).vence) : v;
}
// Cria os lançamentos das contas fixas até o mês pedido.
function garantir(ate) {
  let mudou = false;
  for (const s of S.series) {
    const lim = s.fim && s.fim < ate ? s.fim : ate;
    while (s.ate < lim) {
      s.ate = somaMes(s.ate, 1); mudou = true;
      if (s.ate < s.ini) continue;
      const i = { id: `${s.id.slice(0, 32)}-${s.ate}`, t: s.t, d: s.d, l: s.l, c: s.c, v: s.v, f: s.f, k: s.k, data: noDia(s.ate, s.dia), venc: '', pagoEm: null, serie: s.id };
      i.venc = vencDe(i); S.itens.push(i);
    }
  }
  return mudou;
}
const soma = l => l.reduce((a, i) => a + i.v, 0);
const doMes = m => S.itens.filter(i => mesDe(i.venc) === m);
const contaNoSaldo = i => i.pagoEm && i.pagoEm >= S.saldoData && i.pagoEm <= hoje();
const saldo = () => S.saldoInicial + S.itens.filter(contaNoSaldo).reduce((a, i) => a + (i.t === 'e' ? i.v : -i.v), 0) - soma(S.guardado.filter(g => !g.fora && g.data >= S.saldoData));
// Dinheiro guardado: v positivo guarda, negativo tira. "fora" = já estava guardado antes, não mexe no saldo.
const totalGuardado = () => soma(S.guardado);
const guardadoNoMes = m => soma(S.guardado.filter(g => !g.fora && mesDe(g.data) === m));
const metaDoMes = m => !S.meta ? 0 : S.meta.tipo === 'val' ? S.meta.v : Math.round(soma(doMes(m).filter(i => i.t === 'e')) * S.meta.v / 100);
const faltaGuardar = m => Math.max(0, metaDoMes(m) - guardadoNoMes(m));
const cat = (t, id) => S.cats[t].find(c => c.id === id) || { id, n: 'Outros', e: '📦' };
const titulo = i => i.d || i.l || cat(i.t, i.c).n;
const porCat = l => { const m = {}; for (const i of l) m[i.c] = (m[i.c] || 0) + i.v; return Object.entries(m).sort((a, b) => b[1] - a[1]); };

/* ---------- telas ---------- */
let rel = 'mes';
const noAno = () => aba === 'rel' && rel === 'ano';
let aba = 'inicio', mes = mesDe(hoje()), ano = +hoje().slice(0, 4), filtro = 't', busca = '', colSel = null;
const ic = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  esq: ic('<path d="M15 5l-7 7 7 7"/>'), dir: ic('<path d="M9 5l7 7-7 7"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
  aj: ic('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),
  inicio: ic('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'), lanc: ic('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  contas: ic('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>'), rel: ic('<path d="M5 20v-6M12 20V5M19 20v-9"/>'),
  mais: ic('<path d="M12 5v14M5 12h14"/>')
};
function desenhar() {
  const alvo = noAno() ? `${ano}-12` : mes;
  if (garantir([alvo, `${+hoje().slice(0, 4) + 1}-12`].sort()[1])) salvar();
  const t = noAno() ? String(ano) : mesAno(mes);
  $('#topo').innerHTML = `<div class="mes"><button data-a="ant" aria-label="Voltar">${I.esq}</button><h1>${t}</h1><button data-a="prox" aria-label="Avançar">${I.dir}</button>
    <button class="fim" data-a="ajustes" aria-label="Ajustes">${I.aj}</button></div>` + (aba === 'inicio' ? heroi() : noAno() ? heroiAno() : '');
  $('#tela').innerHTML = { inicio: telaInicio, lanc: telaLanc, contas: telaContas, rel: telaRel }[aba]();
  const b = (k, n) => `<button data-a="aba" data-v="${k}" ${aba === k ? 'aria-current="page"' : ''}>${I[k]}${n}</button>`;
  $('#abas').innerHTML = b('inicio', 'Início') + b('lanc', 'Lançados') + `<button class="mais" data-a="novo" aria-label="Lançar gasto ou entrada">${I.mais}</button>` + b('contas', 'Contas') + b('rel', 'Relatórios');
}
function heroi() {
  const h = hoje(), mh = mesDe(h), l = doMes(mes), sd = saldo();
  const linha = `<button class="linha" data-a="saldo"><p>Tenho agora<br><b class="n">${rs(sd)}</b></p><p>Acertar</p></button>`;
  if (mes !== mh) {
    const g = mes < mh ? guardadoNoMes(mes) : metaDoMes(mes), r = soma(l.filter(i => i.t === 'e')) - soma(l.filter(i => i.t === 's')) - g;
    const txt = mes < mh ? (r < 0 ? 'Faltou neste mês' : 'Sobrou neste mês') : (r < 0 ? 'Vai faltar neste mês' : 'Deve sobrar neste mês');
    return `<div class="heroi"><p>${txt}</p><div class="valor n">${rs(Math.abs(r))}</div><p>${mes < mh ? 'Entradas menos saídas' : 'Com o que já está lançado'}${g > 0 ? `, tirando ${rs(g)} ${mes < mh ? 'guardados' : 'para guardar'}` : ''}</p></div>`;
  }
  const abertos = S.itens.filter(i => !i.pagoEm && mesDe(i.venc) <= mes);
  const livre = sd + soma(abertos.filter(i => i.t === 'e')) - soma(abertos.filter(i => i.t === 's')) - faltaGuardar(mes);
  const dias = ultDia(mes) - +h.slice(8) + 1;
  return `<div class="heroi"><p>${livre < 0 ? 'Vai faltar até o fim do mês' : 'Posso gastar até o fim do mês'}</p><div class="valor n">${rs(Math.abs(livre))}</div>
    <p>${livre > 0 ? `<span class="n">${rs(Math.floor(livre / dias))}</span> por dia, já tirando as contas a pagar${faltaGuardar(mes) ? ' e a parte de guardar' : ''}` : livre < 0 ? `As contas a pagar${faltaGuardar(mes) ? ' e a parte de guardar' : ''} passam do dinheiro que você tem` : 'Já contando o que falta pagar e receber'}</p>${linha}</div>`;
}
function telaInicio() {
  const h = hoje(), l = doMes(mes), E = l.filter(i => i.t === 'e'), G = l.filter(i => i.t === 's');
  const falta = x => { const f = soma(x.filter(i => !i.pagoEm)); return f; };
  let o = avisoNuvem() + convite();
  const atras = S.itens.filter(i => i.t === 's' && !i.pagoEm && i.venc < h);
  const perto = S.itens.filter(i => i.t === 's' && !i.pagoEm && i.venc >= h && difDias(h, i.venc) <= 3);
  if (atras.length) o += `<button class="alerta" data-a="verabertas"><span>Atrasado: <span class="n">${rs(soma(atras))}</span> para pagar</span>${I.dir}</button>`;
  else if (perto.length) o += `<button class="alerta" data-a="verabertas"><span>Vence até ${dm(perto.map(i => i.venc).sort().pop())}: <span class="n">${rs(soma(perto))}</span></span>${I.dir}</button>`;
  if (S.itens.length && (!S.backup || difDias(S.backup, h) >= 30) && S.itens.filter(i => !i.serie).length >= 10)
    o += `<button class="alerta" data-a="ajustes"><span>${S.backup ? 'Faz mais de 30 dias que você não guarda uma cópia' : 'Guarde uma cópia dos seus dados'}</span>${I.dir}</button>`;
  o += `<section class="dupla"><div><span class="sub marca-e">Entrou</span><span class="n">${rs(soma(E))}</span><span class="sub">${falta(E) ? `falta receber ${rs(falta(E))}` : E.length ? 'tudo recebido' : 'nada lançado'}</span></div>
    <div><span class="sub marca-s">Saiu</span><span class="n">${rs(soma(G))}</span><span class="sub">${falta(G) ? `falta pagar ${rs(falta(G))}` : G.length ? 'tudo pago' : 'nada lançado'}</span></div></section>`;
  o += blocoGuardar();
  const cs = porCat(G), ids = new Set(cs.map(c => c[0]));
  for (const k of Object.keys(S.limites)) if (!ids.has(k)) cs.push([k, 0]);
  if (!cs.length) return o + `<div class="vazio"><b>Nenhum gasto em ${nomeMes(mes)}</b>Toque no + aqui embaixo para lançar um gasto ou uma entrada.</div>`;
  const ant = Object.fromEntries(porCat(doMes(somaMes(mes, -1)).filter(i => i.t === 's'))), max = Math.max(...cs.map(c => c[1]), 1), tot = soma(G);
  return o + `<section><h2>Para onde foi o dinheiro</h2><div class="lista">${cs.map(([id, v]) => {
    const c = cat('s', id), lim = S.limites[id], pas = lim && v > lim, d = v - (ant[id] || 0);
    const nota = lim ? (pas ? `<span class="passou-t">Passou ${rs(v - lim)} do limite de ${rs(lim)}</span>` : `Ainda pode ${rs(lim - v)} de ${rs(lim)}`)
      : `${Math.round(v / (tot || 1) * 100)}% dos gastos` + (ant[id] && d ? `, ${rs(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que em ${nomeMes(somaMes(mes, -1))}` : '');
    return `<button class="cat" data-a="cat" data-v="${esc(id)}"><span class="t"><b>${esc(c.e)} ${esc(c.n)}</b><b class="n">${rs(v)}</b></span>
      <span class="barra ${pas ? 'passou' : ''}" style="display:block"><i style="width:${v ? Math.min(100, v / (lim || max) * 100) : 0}%;${v ? '' : 'min-width:0'}"></i></span><span class="sub">${nota}</span></button>`;
  }).join('')}</div><p class="sub" style="margin:8px 2px 0">Toque em uma categoria para colocar um limite por mês.</p></section>`;
}
function blocoGuardar() {
  const m = metaDoMes(mes), g = guardadoNoMes(mes), tot = totalGuardado();
  const txt = !S.meta ? 'Escolha quanto quer guardar todo mês'
    : !m ? 'A parte de guardar aparece quando você lançar uma entrada' : g >= m ? `Meta de ${nomeMes(mes)} cumprida: ${rs(g)}` : `${rs(g)} de ${rs(m)} em ${nomeMes(mes)}`;
  return `<section><h2>Dinheiro guardado</h2><div class="lista"><button class="cat" data-a="guardar"><span class="t"><b>🐷 Total guardado</b><b class="n">${rs(tot)}</b></span>
    ${m ? `<span class="barra" style="display:block"><i style="width:${Math.max(0, Math.min(100, g / m * 100))}%;${g > 0 ? '' : 'min-width:0'}"></i></span>` : ''}<span class="sub">${txt}</span></button></div></section>`;
}
function linhaItem(i, comData) {
  const c = cat(i.t, i.c), h = hoje();
  const sub = [i.d || i.l ? c.n : '', i.d ? i.l : '', FORMAS[i.f], i.pn ? `parcela ${i.pi} de ${i.pn}` : '', i.serie ? 'todo mês' : '', i.data !== i.venc ? `compra em ${dm(i.data)}` : '', comData ? `vence ${dm(i.venc)}` : ''].filter(Boolean).join(', ');
  const est = i.pagoEm ? '' : i.t === 'e' ? 'a receber' : i.venc < h ? 'atrasado' : 'a pagar';
  return `<button class="item" data-a="editar" data-v="${esc(i.id)}"><span class="emo">${esc(c.e)}</span><span class="txt"><b>${esc(titulo(i))}</b><span class="sub">${esc(sub)}</span></span>
    <span class="val n ${i.t}">${i.t === 'e' ? '+ ' : ''}${rs(i.v)}${est ? `<small>${est}</small>` : ''}</span></button>`;
}
function telaLanc() {
  const pil = [['t', 'Tudo'], ['s', 'Saídas'], ['e', 'Entradas']].map(([k, n]) => `<button class="pilula" data-a="filtro" data-v="${k}" aria-pressed="${filtro === k}">${n}</button>`).join('');
  return `<input class="busca" id="busca" type="search" placeholder="Procurar neste mês" aria-label="Procurar neste mês" value="${esc(busca)}"><div class="pilulas">${pil}</div><div id="res" style="display:grid;gap:18px">${listaLanc()}</div>`;
}
function listaLanc() {
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = norm(busca.trim());
  const l = doMes(mes).filter(i => (filtro === 't' || i.t === filtro) && (!q || norm(`${i.d} ${i.l} ${cat(i.t, i.c).n} ${FORMAS[i.f]}`).includes(q))).sort((a, b) => b.venc.localeCompare(a.venc) || b.id.localeCompare(a.id));
  if (!l.length) return `<div class="vazio"><b>Nada encontrado em ${nomeMes(mes)}</b>${q || filtro !== 't' ? 'Tente outra busca ou veja tudo.' : 'Toque no + para lançar.'}</div>`;
  const g = {}; for (const i of l) (g[i.venc] ||= []).push(i);
  return Object.entries(g).map(([d, x]) => `<section><div class="dia"><span>${d === hoje() ? 'Hoje' : new Date(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric' })}</span></div><div class="lista">${x.map(i => linhaItem(i)).join('')}</div></section>`).join('');
}
// Junta as compras do cartão em uma fatura por cartão e vencimento.
const chaveFat = i => i.venc + '|' + (cartaoDe(i.k)?.id || '');
const nomeFat = v => { const n = cartaoDe(v.split('|')[1])?.n || 'Cartão'; return n === 'Cartão' ? 'Fatura do cartão' : `Fatura ${n}`; };
const daFatura = v => S.itens.filter(i => i.t === 's' && i.f === 'credito' && !i.pagoEm && chaveFat(i) === v);
function agrupar(l) {
  const f = {}, o = [];
  for (const i of l) if (i.t === 's' && i.f === 'credito' && S.cartoes.length) (f[chaveFat(i)] ||= []).push(i); else o.push({ venc: i.venc, i });
  for (const [k, x] of Object.entries(f)) o.push({ venc: x[0].venc, k, x });
  return o.sort((a, b) => a.venc.localeCompare(b.venc));
}
function telaContas() {
  const h = hoje(), ab = S.itens.filter(i => !i.pagoEm);
  const linhas = l => agrupar(l).map(g => g.x
    ? `<div class="par"><button class="item" data-a="fatura" data-v="${esc(g.k)}"><span class="emo">💳</span><span class="txt"><b>${esc(nomeFat(g.k))}</b><span class="sub">vence ${dm(g.venc)}, ${g.x.length} ${g.x.length > 1 ? 'compras' : 'compra'}</span><b class="n">${rs(soma(g.x))}</b></span></button><button class="mini" data-a="pagarfat" data-v="${esc(g.k)}">Paguei</button></div>`
    : `<div class="par"><button class="item" data-a="editar" data-v="${esc(g.i.id)}"><span class="emo">${esc(cat(g.i.t, g.i.c).e)}</span><span class="txt"><b>${esc(titulo(g.i))}</b><span class="sub">${g.i.t === 's' ? 'vence' : 'previsto'} ${dm(g.i.venc)}${g.i.pn ? `, parcela ${g.i.pi} de ${g.i.pn}` : ''}</span><b class="n">${rs(g.i.v)}</b></span></button><button class="mini" data-a="pagar" data-v="${esc(g.i.id)}">${g.i.t === 's' ? 'Paguei' : 'Recebi'}</button></div>`).join('');
  const bloco = (n, l) => l.length ? `<section><div class="dia"><h2 style="margin:0;color:var(--tinta)">${n}</h2><b class="n">${rs(soma(l))}</b></div><div class="lista">${linhas(l)}</div></section>` : '';
  const atr = ab.filter(i => i.t === 's' && i.venc < h), ven = ab.filter(i => i.t === 's' && i.venc >= h && mesDe(i.venc) === mes);
  const rec = ab.filter(i => i.t === 'e' && (mesDe(i.venc) === mes || i.venc < h));
  let o = bloco('Atrasadas', atr) + bloco(`A pagar em ${nomeMes(mes)}`, ven) + bloco('A receber', rec);
  if (!o) o = `<div class="vazio"><b>Nada para pagar em ${nomeMes(mes)}</b>Para lançar aluguel, luz ou internet uma vez só, toque no + e marque "Todo mês".</div>`;
  o += blocoParcelas();
  const fx = S.series.filter(s => !s.fim || s.fim >= mesDe(h));
  if (fx.length) {
    const t = x => soma(fx.filter(s => s.t === x));
    o += `<section><h2>O que se repete todo mês</h2><div class="lista">${fx.sort((a, b) => a.dia - b.dia).map(s => `<button class="item" data-a="serie" data-v="${esc(s.id)}"><span class="emo">${esc(cat(s.t, s.c).e)}</span><span class="txt"><b>${esc(titulo(s))}</b><span class="sub">todo dia ${s.dia}</span></span><span class="val n ${s.t}">${s.t === 'e' ? '+ ' : ''}${rs(s.v)}</span></button>`).join('')}</div>
      <p class="sub" style="margin:8px 2px 0">Por mês: saem ${rs(t('s'))}${t('e') ? ` e entram ${rs(t('e'))}` : ''}.</p></section>`;
  }
  return o;
}
// Compras parceladas que ainda têm parcela aberta, separadas por onde foi parcelado.
function blocoParcelas() {
  const g = {}; for (const i of S.itens) if (i.grupo) (g[i.grupo] ||= []).push(i);
  const l = Object.values(g).map(x => ({ x: x.sort((a, b) => a.pi - b.pi), ab: x.filter(i => !i.pagoEm) })).filter(p => p.ab.length);
  const sec = (n, l) => l.length ? `<section><div class="dia"><h2 style="margin:0;color:var(--tinta)">${n}</h2><b class="n">${rs(l.reduce((a, p) => a + soma(p.ab), 0))}</b></div><div class="lista">${l.map(({ x, ab }) => { const i = ab[0]; return `<button class="item" data-a="editar" data-v="${esc(i.id)}"><span class="emo">${esc(cat('s', i.c).e)}</span><span class="txt"><b>${esc(titulo(i))}</b><span class="sub">${i.d && i.l ? esc(i.l) + ', ' : ''}${ab.length === 1 ? 'falta 1 parcela' : `faltam ${ab.length} parcelas`} de ${x[0].pn}, termina em ${nomeMes(ab.at(-1).venc)} de ${ab.at(-1).venc.slice(0, 4)}</span></span><span class="val n">${rs(i.v)}<small>por mês</small></span></button>`; }).join('')}</div></section>` : '';
  const c = l.filter(p => p.x[0].f === 'credito'), o = l.filter(p => p.x[0].f !== 'credito');
  return sec('Parcelado no cartão', c) + sec('Parcelado na loja', o);
}
function resumoMes(m) {
  const l = doMes(m), G = l.filter(i => i.t === 's'), e = soma(l.filter(i => i.t === 'e')), s = soma(G), g = guardadoNoMes(m);
  return { l, G, e, s, g, r: e - s - g };
}
function porCampo(l, f) { const m = {}; for (const i of l) { const k = f(i); if (k) m[k] = (m[k] || 0) + i.v; } return Object.entries(m).sort((a, b) => b[1] - a[1]); }
const porLoja = G => { const nomes = {}; return porCampo(G, i => { const k = (i.l || '').trim().toLowerCase(); if (k) nomes[k] ||= i.l.trim(); return k; }).map(([k, v]) => [nomes[k], v]); };
const comoPaguei = G => porCampo(G, i => i.grupo ? (i.f === 'credito' ? 'Parcelado no cartão' : 'Parcelado na loja') : FORMAS[i.f]);
function telaRel() {
  const alt = `<div class="pilulas">${[['mes', 'Por mês'], ['ano', 'Ano todo']].map(([k, n]) => `<button class="pilula" data-a="rel" data-v="${k}" aria-pressed="${rel === k}">${n}</button>`).join('')}</div>`;
  return alt + (rel === 'ano' ? telaAno() : telaRelMes());
}
function telaRelMes() {
  const x = resumoMes(mes), am = somaMes(mes, -1), a = resumoMes(am);
  if (!x.l.length && !x.g) return `<div class="vazio"><b>Nada lançado em ${nomeMes(mes)}</b>O relatório aparece quando você lançar entradas e saídas deste mês.</div>`;
  const tem = a.l.length > 0, li = (n, v, k) => `<tr><th scope="row">${n}</th><td class="n">${rs(v)}</td>${tem ? `<td class="n sub" style="font-weight:400">${rs(k)}</td>` : ''}</tr>`;
  const tab = (t, l) => l.length ? `<section><h2>${t}</h2><div class="lista"><table class="dois"><tbody>${l.map(([n, v]) => `<tr><th scope="row">${esc(n)}</th><td class="n">${rs(v)}</td><td class="n sub" style="font-weight:400">${Math.round(v / x.s * 100)}%</td></tr>`).join('')}</tbody></table></div></section>` : '';
  const Ent = x.l.filter(i => i.t === 'e'), ab = soma(x.G.filter(i => !i.pagoEm));
  return `<section><h2>Resumo de ${nomeMes(mes)}</h2><div class="lista"><table class="dois">${tem ? `<thead><tr><th></th><th scope="col">${nomeMes(mes)}</th><th scope="col">${nomeMes(am)}</th></tr></thead>` : ''}<tbody>${li('Entrou', x.e, a.e)}${li('Saiu', x.s, a.s)}${li('Guardei', x.g, a.g)}${li(x.r < 0 ? 'Faltou' : 'Sobrou', tem ? x.r : Math.abs(x.r), a.r)}</tbody></table></div>
    ${ab ? `<p class="sub" style="margin:8px 2px 0">Das saídas, ${rs(ab)} ainda não foram pagos.</p>` : ''}</section>
    ${tab('Tipo de despesa', porCat(x.G).map(([id, v]) => [`${cat('s', id).e} ${cat('s', id).n}`, v]))}${tab('Como paguei', comoPaguei(x.G))}${tab('Onde comprei', porLoja(x.G))}
    ${Ent.length ? `<section><h2>De onde veio</h2><div class="lista"><table class="dois"><tbody>${porCampo(Ent, i => i.c).map(([id, v]) => `<tr><th scope="row">${esc(cat('e', id).e)} ${esc(cat('e', id).n)}</th><td class="n">${rs(v)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <button class="sec" data-a="enviarrel">Enviar relatório</button>`;
}
async function enviarRel() {
  const x = resumoMes(mes), bl = (t, l) => l.length ? `\n*${t}*\n${l.map(([n, v]) => `${n}: ${rs(v)}`).join('\n')}\n` : '';
  const txt = `*Relatório de ${nomeMes(mes)} de ${mes.slice(0, 4)}*\n\nEntrou: ${rs(x.e)}\nSaiu: ${rs(x.s)}\nGuardei: ${rs(x.g)}\n${x.r < 0 ? 'Faltou' : 'Sobrou'}: ${rs(Math.abs(x.r))}\n`
    + bl('Tipo de despesa', porCat(x.G).map(([id, v]) => [cat('s', id).n, v])) + bl('Como paguei', comoPaguei(x.G)) + bl('Onde comprei', porLoja(x.G));
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); avisar('Relatório copiado. É só colar onde quiser.'); } }
  catch (e) { if (e.name !== 'AbortError') avisar('Não consegui enviar o relatório.'); }
}
const dadosAno = () => MESES.map((n, k) => { const l = doMes(`${ano}-${p2(k + 1)}`); const e = soma(l.filter(i => i.t === 'e')), s = soma(l.filter(i => i.t === 's')), g = guardadoNoMes(`${ano}-${p2(k + 1)}`); return { n, e, s, g, r: e - s - g }; });
function heroiAno() {
  const d = dadosAno(), r = d.reduce((a, x) => a + x.r, 0), passado = ano < +hoje().slice(0, 4);
  return `<div class="heroi"><p>${passado ? (r < 0 ? 'Faltou no ano' : 'Sobrou no ano') : (r < 0 ? 'Vai faltar no ano' : 'Deve sobrar no ano')}</p><div class="valor n">${rs(Math.abs(r))}</div>${passado ? '' : '<p>Com tudo o que já está lançado, até o que ainda vai vencer</p>'}</div>`;
}
function telaAno() {
  const d = dadosAno(), max = Math.max(...d.map(x => Math.max(x.e, x.s)));
  if (!max) return `<div class="vazio"><b>Nada lançado em ${ano}</b>Os meses aparecem aqui conforme você lança.</div>`;
  const k = colSel ?? (ano === +hoje().slice(0, 4) ? +hoje().slice(5, 7) - 1 : d.findIndex(x => x.e || x.s)), x = d[k];
  const alt = v => v ? `height:max(2px,${v / max * 100}%)` : 'height:0';
  const G = S.itens.filter(i => i.t === 's' && i.venc.startsWith(ano + '-')), cs = porCat(G), mc = cs[0]?.[1] || 1;
  return `<section class="graf"><div class="leg"><span class="marca-e">Entrou</span><span class="marca-s">Saiu</span></div>
    <div class="cols">${d.map((m, j) => `<button data-a="col" data-v="${j}" aria-pressed="${j === k}" aria-label="${m.n}: entrou ${rs(m.e)}, saiu ${rs(m.s)}"><span class="bs"><i style="${alt(m.e)}"></i><i style="${alt(m.s)}"></i></span><span>${m.n[0].toUpperCase()}</span></button>`).join('')}</div>
    <div class="det"><b>${x.n[0].toUpperCase() + x.n.slice(1)}</b>: entrou ${rs(x.e)}, saiu ${rs(x.s)},${x.g ? ` guardei ${rs(x.g)},` : ''} ${x.r < 0 ? 'faltou' : 'sobrou'} <b class="n">${rs(Math.abs(x.r))}</b></div></section>
    <section><h2>Mês a mês, em reais</h2><div class="lista"><table><thead><tr><th scope="col">Mês</th><th scope="col">Entrou</th><th scope="col">Saiu</th><th scope="col">Guardei</th><th scope="col">Sobrou</th></tr></thead><tbody>${d.map(m => `<tr><th scope="row">${m.n}</th><td class="n">${semRs(m.e)}</td><td class="n">${semRs(m.s)}</td><td class="n">${semRs(m.g)}</td><td class="n ${m.r < 0 ? 'passou-t' : ''}">${semRs(m.r)}</td></tr>`).join('')}</tbody></table></div></section>
    ${cs.length ? `<section><h2>Onde mais gastei em ${ano}</h2><div class="lista">${cs.map(([id, v]) => `<div class="cat"><span class="t"><b>${esc(cat('s', id).e)} ${esc(cat('s', id).n)}</b><b class="n">${rs(v)}</b></span><span class="barra" style="display:block"><i style="width:${v / mc * 100}%"></i></span></div>`).join('')}</div></section>` : ''}`;
}

/* ---------- janelas ---------- */
const folha = $('#folha');
function abrir(html) { folha.innerHTML = html; if (!folha.open) folha.showModal(); folha.scrollTop = 0; }
const fechar = () => folha.open && folha.close();
const cab = t => `<div class="cab"><h2>${t}</h2><button type="button" data-a="fechar" aria-label="Fechar">${I.x}</button></div>`;
let tAviso;
function avisar(msg, desfazer) {
  const a = $('#aviso'); a.innerHTML = `<div><span>${esc(msg)}</span>${desfazer ? '<button>Desfazer</button>' : ''}</div>`;
  if (desfazer) a.querySelector('button').onclick = () => { a.innerHTML = ''; desfazer(); };
  clearTimeout(tAviso); tAviso = setTimeout(() => a.innerHTML = '', desfazer ? 7000 : 4500);
}

let F = null; // formulário aberto
function abrirForm(i, serie) {
  const h = hoje();
  F = i ? { modo: 'item', id: i.id, t: i.t, c: i.c, f: i.f, k: cartaoDe(i.k)?.id, v: i.v, d: i.d, l: i.l || '', data: i.data, pago: !!i.pagoEm, rep: 'nao', n: 2, tocouPago: true, grupo: i.serie || i.grupo, serie: i.serie, pn: i.pn, pi: i.pi }
    : serie ? { modo: 'serie', id: serie.id, t: serie.t, c: serie.c, f: serie.f, k: cartaoDe(serie.k)?.id, v: serie.v, d: serie.d, l: serie.l || '', dia: serie.dia }
      : { modo: 'novo', t: 's', c: '', f: 'pix', k: S.cartoes[0]?.id, v: 0, d: '', l: '', data: h, pago: true, rep: 'nao', n: 2, tocouPago: false };
  desenharForm();
  if (F.modo === 'novo') $('#v').focus();
}
function lerForm() {
  const g = id => folha.querySelector('#' + id);
  if (g('v')) F.v = cent(g('v').value);
  if (g('d')) F.d = g('d').value.trim();
  if (g('l')) F.l = g('l').value.trim();
  if (g('data')) F.data = g('data').value;
  if (g('n')) F.n = Math.floor(+g('n').value) || 0;
  if (g('dia')) F.dia = +g('dia').value;
  if (g('pago')) F.pago = g('pago').checked;
  if (g('fecha')) { F.fecha = +g('fecha').value; F.vence = +g('vence').value; }
}
function desenharForm() {
  const cred = F.f === 'credito' && F.t === 's', novo = F.modo === 'novo', serie = F.modo === 'serie';
  const pil = (l, campo, val) => l.map(([k, n]) => `<button type="button" class="pilula" data-a="campo" data-c="${campo}" data-v="${esc(k)}" aria-pressed="${val === k}">${esc(n)}</button>`).join('');
  const parc = F.rep === 'parc' || !!F.pn;
  const formas = parc ? [['credito', 'No cartão de crédito'], ['loja', 'Na loja mesmo']] : Object.entries(FORMAS).filter(([k]) => (k !== 'loja' || F.f === 'loja') && (F.t === 's' || k !== 'credito'));
  const lojas = [...new Set(S.itens.map(i => i.l).filter(Boolean))].slice(-60);
  abrirManter(`<form novalidate>${cab(novo ? 'Lançar' : serie ? 'Repete todo mês' : 'Editar')}
    ${novo ? `<div class="troca"><button type="button" data-a="campo" data-c="t" data-v="s" aria-pressed="${F.t === 's'}">Gastei</button><button type="button" class="te" data-a="campo" data-c="t" data-v="e" aria-pressed="${F.t === 'e'}">Recebi</button></div>` : ''}
    <label class="c"><span>${F.rep === 'parc' ? 'Valor total da compra' : 'Valor'}</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(F.v)}"></label>
    <fieldset><legend>Categoria</legend><div class="pilulas">${pil(S.cats[F.t].map(c => [c.id, `${c.e} ${c.n}`]), 'c', F.c)}</div></fieldset>
    ${novo ? `<fieldset><legend>${F.t === 's' ? 'À vista, parcelado ou todo mês?' : 'Repete?'}</legend><div class="pilulas">${pil([['nao', F.t === 's' ? 'À vista' : 'Só desta vez'], ...(F.t === 's' ? [['parc', 'Parcelado']] : []), ['mes', 'Todo mês']], 'rep', F.rep)}</div></fieldset>` : ''}
    ${F.rep === 'parc' ? `<label class="c"><span>Número de parcelas</span><input id="n" type="number" inputmode="numeric" min="1" max="120" value="${F.n || ''}"></label><p class="dica" id="dparc"></p>` : ''}
    <fieldset><legend>${parc ? 'Parcelei onde?' : F.t === 's' ? 'Como paguei' : 'Como recebi'}</legend><div class="pilulas">${pil(formas, 'f', F.f)}</div></fieldset>
    ${cred && S.cartoes.length > 1 ? `<fieldset><legend>Qual cartão?</legend><div class="pilulas">${pil(S.cartoes.map(c => [c.id, c.n]), 'k', F.k)}</div></fieldset>` : ''}
    ${cred ? (S.cartoes.length ? (serie ? '' : `<p class="dica" id="dfat"></p>`) : `<div class="dica">Para saber em qual fatura a compra entra, informe uma vez só:<div class="lado" style="margin-top:10px"><label class="c"><span>Dia que fecha</span><input id="fecha" type="number" inputmode="numeric" min="1" max="31" value="${F.fecha || ''}"></label><label class="c"><span>Dia que vence</span><input id="vence" type="number" inputmode="numeric" min="1" max="31" value="${F.vence || ''}"></label></div></div>`) : ''}
    ${serie ? `<label class="c"><span>Dia do mês</span><input id="dia" type="number" inputmode="numeric" min="1" max="31" value="${F.dia}"></label>`
      : `<label class="c"><span>${cred ? 'Dia da compra' : F.rep === 'parc' ? 'Dia da primeira parcela' : F.pn ? 'Dia que vence' : 'Dia'}</span><input id="data" type="date" value="${esc(F.data)}"></label>`}
    ${F.t === 's' ? `<label class="c"><span>Loja ou lugar (se quiser)</span><input id="l" maxlength="60" autocomplete="off" list="lojas" value="${esc(F.l)}"><datalist id="lojas">${lojas.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>` : ''}
    <label class="c"><span>Descrição (se quiser)</span><input id="d" maxlength="80" autocomplete="off" value="${esc(F.d)}"></label>
    ${serie || (cred && novo) ? '' : `<label class="check"><input id="pago" type="checkbox" ${F.pago ? 'checked' : ''}><span>${F.t === 's' ? 'Já paguei' : 'Já recebi'}${F.rep !== 'nao' && novo ? (F.rep === 'parc' ? ' a primeira parcela' : ' a deste mês') : ''}</span></label>`}
    <p id="erro" class="passou-t" role="alert"></p>
    ${serie ? '<p class="dica">A mudança vale deste mês em diante, para o que ainda não foi pago.</p>' : ''}
    <button class="pri" type="submit">Salvar</button>
    ${serie ? `<button type="button" class="sec perigo" data-a="pararserie" data-v="${esc(F.id)}">Parar de repetir</button>` : ''}
    ${F.modo === 'item' ? `<button type="button" class="sec perigo" data-a="apagar" data-v="${esc(F.id)}">Apagar só este</button>${F.grupo ? `<button type="button" class="sec perigo" data-a="apagarprox" data-v="${esc(F.id)}">Apagar este e os próximos</button>` : ''}` : ''}</form>`);
  dicas();
}
function abrirManter(html) { const y = folha.scrollTop; abrir(html); folha.scrollTop = y; }
function dicas() {
  const a = $('#dparc'), b = $('#dfat');
  if (a) a.textContent = F.n >= 1 && F.v ? `${F.n} ${F.n > 1 ? 'parcelas' : 'parcela'} de ${rs(Math.floor(F.v / F.n))}` : 'Informe o valor total e o número de parcelas.';
  if (b) b.textContent = F.data ? `Entra na fatura que vence em ${dm(vencFatura(F.data, F.k))}. Quando pagar a fatura, marque em Contas; não lance a fatura de novo.` : '';
}
const parcAberto = () => F.rep === 'parc' || !!F.pn;
function salvarForm() {
  lerForm();
  const erro = m => { $('#erro').textContent = m; $('#erro').scrollIntoView({ block: 'center' }); };
  if (!F.v) return erro('Coloque o valor.');
  if (!F.c) return erro('Escolha a categoria.');
  const cred = F.f === 'credito' && F.t === 's', d31 = x => Number.isInteger(x) && x >= 1 && x <= 31;
  if (F.modo !== 'serie' && !/^20\d\d-\d\d-\d\d$/.test(F.data)) return erro('Coloque o dia.');
  if (F.modo === 'serie' && !d31(F.dia)) return erro('O dia vai de 1 a 31.');
  if (cred && !S.cartoes.length && !(d31(F.fecha) && d31(F.vence))) return erro('Coloque o dia que o cartão fecha e o dia que vence.');
  if (parcAberto() && F.f !== 'credito' && F.f !== 'loja') return erro('Diga se parcelou no cartão ou na loja.');
  if (F.rep === 'parc' && !(F.n >= 1 && F.n <= 120)) return erro('O número de parcelas vai de 1 a 120.');
  if (F.rep === 'parc' && F.v < F.n) return erro('O valor é pequeno demais para dividir.');
  let msg = 'Salvo';
  const fez = mudar(() => {
    if (cred && !S.cartoes.length) S.cartoes.push({ id: 'principal', n: 'Cartão', fecha: F.fecha, vence: F.vence });
    const base = { t: F.t, c: F.c, f: F.f, k: cred ? cartaoDe(F.k).id : undefined, d: F.d, l: F.t === 's' ? F.l : '' }, h = hoje();
    const pagoEm = i => i.venc < h ? i.venc : h;
    if (F.modo === 'novo') {
      if (F.rep === 'mes') {
        const m = mesDe(F.data), s = { id: novoId(), ...base, v: F.v, dia: +F.data.slice(8), ini: m, ate: somaMes(m, -1), fim: null };
        S.series.push(s); garantir(somaMes(m, 0) > `${+h.slice(0, 4) + 1}-12` ? m : `${+h.slice(0, 4) + 1}-12`);
        const i = S.itens.find(x => x.serie === s.id && x.data === F.data);
        if (F.pago && !cred) i.pagoEm = pagoEm(i);
        msg = 'Salvo para todos os meses';
      } else {
        const n = F.rep === 'parc' ? F.n : 1, grupo = novoId(), cada = Math.floor(F.v / n);
        for (let k = 1; k <= n; k++) {
          const i = { id: novoId(), ...base, v: k === 1 ? F.v - cada * (n - 1) : cada, data: cred || k === 1 ? F.data : noDia(somaMes(mesDe(F.data), k - 1), +F.data.slice(8)), venc: '', pagoEm: null };
          if (n > 1) { i.grupo = grupo; i.pi = k; i.pn = n; }
          i.venc = vencDe(i); if (k === 1 && F.pago && !cred) i.pagoEm = pagoEm(i);
          S.itens.push(i);
          if (k === 1 && cred) msg = `Salvo na fatura de ${dm(i.venc)}`;
        }
      }
    } else if (F.modo === 'item') {
      const i = S.itens.find(x => x.id === F.id), era = i.pagoEm;
      Object.assign(i, base, { v: F.v, data: F.data }); i.venc = vencDe(i);
      i.pagoEm = F.pago ? era || (i.venc < h && i.venc >= S.saldoData ? i.venc : h) : null;
    } else {
      const s = S.series.find(x => x.id === F.id), m = mesDe(h);
      Object.assign(s, base, { v: F.v, dia: F.dia });
      for (const i of S.itens) if (i.serie === s.id && !i.pagoEm && mesDe(i.data) >= m) { Object.assign(i, base, { v: F.v, data: noDia(mesDe(i.data), F.dia) }); i.venc = vencDe(i); }
    }
  }, 'Salvo');
  if (fez) { if (msg !== 'Salvo') $('#aviso span').textContent = msg; fechar(); }
}
function abrirSaldo(primeira) {
  abrir(`<form data-f="saldo" novalidate>${primeira ? '<h2 style="font-size:1.35rem;margin:8px 0 0">Quanto dinheiro você tem hoje?</h2><p class="sub">Some a conta do banco e o dinheiro na mão. O app parte desse valor.</p>' : cab('Acertar o saldo') + '<p class="sub">Se o valor do app não bate com o que você tem, coloque aqui o valor certo.</p>'}
    <label class="c"><span>Tenho agora</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(primeira ? 0 : Math.max(0, saldo()))}"></label>
    <label class="check"><input id="neg" type="checkbox" ${!primeira && saldo() < 0 ? 'checked' : ''}><span>Estou no negativo</span></label>
    <button class="pri">${primeira ? 'Começar' : 'Salvar'}</button></form>`);
  $('#v').value = rs(primeira ? 0 : Math.abs(saldo()));
}
function abrirGuardar() {
  const m = S.meta, l = [...S.guardado].reverse();
  abrir(`<div class="corpo">${cab('Dinheiro guardado')}<div><p class="sub">Total guardado</p><b class="n" style="font-size:1.7rem">${rs(totalGuardado())}</b></div>
    <form data-f="guardar" style="padding:0" novalidate><label class="c"><span>Valor</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(faltaGuardar(mesDe(hoje())))}"></label>
      <label class="check"><input id="fora" type="checkbox"><span>Já estava guardado antes (não tira do meu saldo)</span></label>
      <div class="lado"><button class="pri" value="mais">Guardar</button><button class="sec" value="menos">Tirar</button></div></form>
    <form data-f="meta" style="padding:0" novalidate><h2 style="margin:0">Quanto guardar todo mês</h2><p class="sub">O app separa essa parte antes de dizer quanto você pode gastar. Deixe vazio para não separar.</p>
      <div class="lado"><input id="mv" inputmode="numeric" aria-label="Quanto guardar" placeholder="Ex.: 10" autocomplete="off" value="${m ? (m.tipo === 'pct' ? m.v : Math.round(m.v / 100)) : ''}"><select id="mt" aria-label="Tipo"><option value="pct">% do que entrar</option><option value="val" ${m?.tipo === 'val' ? 'selected' : ''}>reais por mês</option></select></div><button class="sec">Salvar meta</button></form>
    ${l.length ? `<h2 style="margin:4px 0 -8px">Histórico</h2><div class="lista">${l.map(g => `<div class="par"><div class="item"><span class="txt"><b>${g.v < 0 ? 'Tirei' : 'Guardei'} ${rs(Math.abs(g.v))}</b><span class="sub">${dm(g.data)}/${g.data.slice(0, 4)}${g.fora ? ', já estava guardado' : ''}</span></span></div><button class="mini" data-a="apagarg" data-v="${esc(g.id)}">Apagar</button></div>`).join('')}</div>` : ''}</div>`);
}
function abrirCat(id) {
  const c = cat('s', id), l = doMes(mes).filter(i => i.t === 's' && i.c === id).sort((a, b) => b.venc.localeCompare(a.venc));
  abrir(`<form data-f="limite" data-v="${esc(id)}" novalidate>${cab(`${esc(c.e)} ${esc(c.n)}`)}
    <label class="c"><span>Limite por mês (deixe zero para não ter)</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(S.limites[id] || 0)}"></label><button class="pri">Salvar limite</button>
    ${l.length ? `<h2 style="margin:8px 0 -8px">Gastos em ${nomeMes(mes)}</h2><div class="lista">${l.map(i => linhaItem(i)).join('')}</div>` : ''}</form>`);
}
function abrirAjustes() {
  const cartao = c => `<form data-f="cartao" data-v="${esc(c?.id || '')}" style="padding:0" novalidate>${c ? '' : '<h2 style="margin:0">Adicionar cartão</h2>'}<label class="c"><span>Nome do cartão</span><input id="cn" maxlength="30" autocomplete="off" placeholder="Ex.: Nubank" value="${esc(c?.n || '')}"></label><div class="lado"><label class="c"><span>Dia que fecha</span><input id="fecha" type="number" inputmode="numeric" min="1" max="31" value="${c?.fecha || ''}"></label><label class="c"><span>Dia que vence</span><input id="vence" type="number" inputmode="numeric" min="1" max="31" value="${c?.vence || ''}"></label></div><button class="sec">${c ? 'Salvar cartão' : 'Adicionar cartão'}</button></form>`;
  abrir(`<div class="corpo">${cab('Ajustes')}${blocoNuvem()}${blocoAvisos()}
    <section><h2>Cópia dos dados</h2><p class="sub" style="margin-bottom:10px">${logado() ? 'Uma cópia a mais, por segurança.' : 'Seus dados ficam só neste celular. Se ele quebrar ou se você apagar o app, só a cópia traz tudo de volta.'} Mande para o seu WhatsApp ou e-mail.</p>
      <div style="display:grid;gap:10px"><button class="pri" data-a="backup">Guardar uma cópia</button><button class="sec" data-a="restaurar">Trazer de um arquivo</button><button class="sec" data-a="colar">Colar meu link</button></div>
      <p class="sub" style="margin-top:8px">${S.backup ? `Última cópia: ${dm(S.backup)}/${S.backup.slice(0, 4)}` : 'Nenhuma cópia feita ainda.'}</p><input id="arq" type="file" accept=".json,application/json" hidden></section>
    ${S.cartoes.length ? '<h2 style="margin:0">Cartões de crédito</h2>' : ''}${S.cartoes.map(cartao).join('')}${cartao()}
    <form data-f="novacat" style="padding:0" novalidate><h2 style="margin:0">Nova categoria</h2><input id="ncat" maxlength="40" placeholder="Nome" aria-label="Nome da categoria" autocomplete="off"><select id="tcat" aria-label="Tipo"><option value="s">De gasto</option><option value="e">De entrada</option></select><button class="sec">Criar categoria</button></form>
  </div>`);
}
async function backup() {
  const nome = `controle-financeiro-${hoje()}.json`, txt = JSON.stringify({ ...S, backup: hoje() });
  const arq = new File([txt], nome, { type: 'application/json' });
  const feito = () => { S.backup = hoje(); salvar(); desenhar(); abrirAjustes(); };
  // O Android só deixa compartilhar alguns tipos; texto é aceito por todos.
  const comp = [arq, new File([txt], nome.replace('.json', '.txt'), { type: 'text/plain' })].find(a => navigator.canShare?.({ files: [a] }));
  if (comp && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ files: [comp], title: 'Cópia do Controle Financeiro' }); feito(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); feito(); avisar('Cópia salva em Downloads');
}
async function restaurar(arq) {
  let n; try { n = conferir(JSON.parse(await arq.text())); } catch (e) { fechar(); return avisar('Esse arquivo não é uma cópia deste app.'); }
  if (!S.itens.length && !S.guardado.length) { const sd = S.saldoInicial; fechar(); return mudar(() => { S = n; if (!n.saldoInicial) S.saldoInicial = sd; }, 'Dados trazidos do arquivo'); }
  escolher(n);
}
function escolher(n) {
  recebido = n;
  abrir(`<div class="corpo">${cab('Trazer dados')}<p>O arquivo tem ${n.itens.length} lançamentos. O que você quer fazer?</p>
    <button class="pri" data-a="juntar">Juntar com o que já tenho</button><p class="sub" style="margin-top:-8px">Só acrescenta o que falta. Nada é apagado.</p>
    <button class="sec perigo" data-a="trocar">Trocar tudo pelo arquivo</button><p class="sub" style="margin-top:-8px">Apaga o que está neste celular e deixa só o que está no arquivo.</p></div>`);
}
let recebido = null; // arquivo lido, esperando a escolha
// Link com as contas: os dados vêm depois do # e por isso não são enviados para a internet.
async function lerLink(texto) {
  let n;
  try {
    const cod = /(?:^|[#&])d=([\w-]{20,60000})/.exec(texto.trim())[1];
    const bytes = Uint8Array.from(atob(cod.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    n = conferir(JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()));
  } catch (e) { return false; }
  if (S.itens.length || S.guardado.length) { escolher(n); return true; }
  recebido = n;
  abrir(`<div class="corpo">${cab('Colocar suas contas')}<p>Este link tem ${n.series.length} contas de todo mês e ${n.itens.length} lançamentos, com saldo de <b class="n">${rs(n.saldoInicial)}</b>.</p>
    <p class="sub">Só continue se foi você que mandou este link.</p>
    <button class="pri" data-a="trocar">Colocar no app</button><button class="sec" data-a="fechar">Agora não</button></div>`);
  return true;
}
async function abrirDoLink() {
  const h = location.hash; history.replaceState(null, '', location.pathname);
  if (await lerLink(h)) return;
  avisar('Não consegui ler esse link. Copie ele inteiro e tente de novo.');
  if (!S.iniciado) abrirSaldo(true);
}
function abrirColar() {
  abrir(`<form data-f="colar" novalidate>${cab('Colar meu link')}<p class="sub">Copie o link inteiro no WhatsApp e cole aqui.</p>
    <label class="c"><span>Link</span><textarea id="link" rows="4" autocomplete="off" spellcheck="false"></textarea></label><button class="pri">Continuar</button></form>`);
}
// Acrescenta só o que ainda não existe aqui; saldo e ajustes deste celular continuam valendo.
function juntar(n) {
  const falta = (a, b) => { const ids = new Set(a.map(x => x.id)); return b.filter(x => !ids.has(x.id)); };
  const novos = falta(S.itens, n.itens).filter(i => !i.serie || !S.series.some(s => s.id === i.serie));
  for (const t of ['s', 'e']) S.cats[t].push(...falta(S.cats[t], n.cats[t]));
  S.series.push(...falta(S.series, n.series)); S.itens.push(...novos); S.guardado.push(...falta(S.guardado, n.guardado));
  S.cartoes.push(...falta(S.cartoes, n.cartoes)); S.meta ||= n.meta; S.limites = { ...n.limites, ...S.limites };
  for (const i of novos) if (!i.pagoEm) i.venc = vencDe(i);
  return novos.length;
}

/* ---------- toques ---------- */
const acoes = {
  aba: v => { aba = v; busca = ''; colSel = null; desenhar(); scrollTo(0, 0); },
  rel: v => { rel = v; colSel = null; if (v === 'ano') ano = +mes.slice(0, 4); desenhar(); }, enviarrel: enviarRel, guardar: abrirGuardar,
  apagarg: v => { fechar(); mudar(() => { S.guardado = S.guardado.filter(g => g.id !== v); }, 'Apagado'); },
  ant: () => { if (noAno()) { ano--; colSel = null; } else mes = somaMes(mes, -1); desenhar(); },
  prox: () => { const lim = +hoje().slice(0, 4) + 5; if (noAno()) { if (ano < lim) ano++; colSel = null; } else if (mes < `${lim}-12`) mes = somaMes(mes, 1); desenhar(); },
  novo: () => abrirForm(), fechar, ajustes: abrirAjustes, saldo: () => abrirSaldo(false), cat: abrirCat, backup, colar: abrirColar, entrar: abrirEntrar, sair, ligaravisos: ligarAvisos, testaraviso: testarAviso, desligaravisos: desligarAvisos, restaurar: () => $('#arq').click(),
  verabertas: () => { mes = mesDe(hoje()); const p = S.itens.filter(i => i.t === 's' && !i.pagoEm).map(i => i.venc).sort()[0]; if (p && mesDe(p) > mes) mes = mesDe(p); acoes.aba('contas'); },
  juntar: () => { const n = recebido; let q = 0; fechar(); if (mudar(() => { q = juntar(n); }, 'Pronto')) $('#aviso span').textContent = q ? `${q} lançamentos acrescentados` : 'Você já tinha tudo desse arquivo'; },
  trocar: () => { const n = recebido; fechar(); mudar(() => { S = n; }, 'Pronto, suas contas estão no app'); navigator.storage?.persist?.(); },
  filtro: v => { filtro = v; desenhar(); }, col: v => { colSel = +v; desenhar(); },
  editar: v => abrirForm(S.itens.find(i => i.id === v)), serie: v => abrirForm(null, S.series.find(s => s.id === v)),
  pagar: v => { const i = S.itens.find(x => x.id === v); mudar(() => { i.pagoEm = hoje(); }, i.t === 's' ? 'Marcado como pago' : 'Marcado como recebido'); },
  pagarfat: v => mudar(() => { for (const i of daFatura(v)) i.pagoEm = hoje(); }, 'Fatura marcada como paga'),
  fatura: v => { const l = daFatura(v); abrir(`<div class="corpo">${cab(`${esc(nomeFat(v))}, ${dm(v)}`)}<div class="lista">${l.map(i => linhaItem(i)).join('')}</div></div>`); },
  campo: (v, b) => {
    lerForm(); const c = b.dataset.c; F[c] = v;
    if (c === 't') { F.c = ''; if (v === 'e') { if (F.f === 'credito') F.f = 'pix'; if (F.rep === 'parc') F.rep = 'nao'; } }
    if (c === 'rep') { if (v === 'parc') { if (F.f !== 'credito') F.f = ''; } else if (!F.f || F.f === 'loja') F.f = 'pix'; }
    if (c === 'f' || c === 'rep') { if (F.f === 'loja' && !F.tocouPago) F.pago = false; else if (!F.tocouPago) F.pago = F.data <= hoje(); }
    desenharForm();
    folha.querySelector(`[data-c="${c}"][data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true });
  },
  apagar: v => { fechar(); mudar(() => { S.itens = S.itens.filter(i => i.id !== v); }, 'Apagado'); },
  apagarprox: v => {
    const a = S.itens.find(i => i.id === v); fechar();
    mudar(() => {
      if (a.serie) { const s = S.series.find(x => x.id === a.serie); if (s) s.fim = somaMes(mesDe(a.data), -1); S.itens = S.itens.filter(i => !(i.serie === a.serie && i.data >= a.data)); }
      else S.itens = S.itens.filter(i => !(i.grupo === a.grupo && i.pi >= a.pi));
    }, 'Apagado, este e os próximos');
  },
  pararserie: v => {
    fechar(); const m = mesDe(hoje());
    mudar(() => { S.series.find(x => x.id === v).fim = somaMes(m, -1); S.itens = S.itens.filter(i => !(i.serie === v && mesDe(i.data) >= m && !i.pagoEm)); }, 'Não repete mais');
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) acoes[b.dataset.a](b.dataset.v, b);
  else if (e.target === folha && S.iniciado) { const r = folha.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) fechar(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'v') { t.value = rs(cent(t.value)); t.setSelectionRange(t.value.length, t.value.length); }
  if (t.id === 'busca') { busca = t.value; $('#res').innerHTML = listaLanc(); return; }
  if (F && folha.querySelector('form:not([data-f])')) {
    if (t.id === 'pago') F.tocouPago = true;
    lerForm();
    if (t.id === 'data' && !F.tocouPago && $('#pago')) { F.pago = F.data <= hoje(); $('#pago').checked = F.pago; }
    dicas();
  }
});
document.addEventListener('focusin', e => { if (e.target.id === 'v') setTimeout(() => e.target.setSelectionRange?.(99, 99)); });
document.addEventListener('change', e => { if (e.target.id === 'arq' && e.target.files[0]) restaurar(e.target.files[0]); });
folha.addEventListener('cancel', e => { if (!S.iniciado) e.preventDefault(); });
folha.addEventListener('close', () => { F = null; folha.innerHTML = ''; if (!S.iniciado) abrirSaldo(true); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, q = id => f.querySelector('#' + id);
  if (!f.dataset.f) return salvarForm();
  if (f.dataset.f === 'saldo') {
    const v = cent(q('v').value) * (q('neg').checked ? -1 : 1), prim = !S.iniciado;
    mudar(() => { S.iniciado = true; S.saldoInicial += v - saldo(); }, prim ? '' : 'Saldo acertado'); fechar();
    if (prim) navigator.storage?.persist?.();
  } else if (f.dataset.f === 'guardar') {
    const v = cent(q('v').value), tira = e.submitter?.value === 'menos', fora = q('fora').checked;
    if (!v) return avisarNaFolha(f, 'Coloque o valor.');
    if (tira && v > totalGuardado()) return avisarNaFolha(f, 'Você não tem tudo isso guardado.');
    fechar(); mudar(() => { S.guardado.push({ id: novoId(), data: hoje(), v: tira ? -v : v, fora: fora && !tira }); }, tira ? 'Tirado do guardado' : 'Guardado');
  } else if (f.dataset.f === 'entrar') {
    entrar(f, q('em').value.trim(), q('se').value);
  } else if (f.dataset.f === 'colar') {
    lerLink(q('link').value).then(ok => { if (!ok) avisarNaFolha(f, 'Não consegui ler esse link. Copie ele inteiro.'); });
  } else if (f.dataset.f === 'meta') {
    const n = cent(q('mv').value), tipo = q('mt').value;
    if (tipo === 'pct' && n > 100) return avisarNaFolha(f, 'A porcentagem vai até 100.');
    fechar(); mudar(() => { S.meta = n ? { tipo, v: tipo === 'pct' ? n : n * 100 } : null; }, n ? 'Meta salva' : 'Sem meta');
  } else if (f.dataset.f === 'limite') {
    const v = cent(q('v').value), id = f.dataset.v; fechar(); mudar(() => { if (v) S.limites[id] = v; else delete S.limites[id]; }, v ? 'Limite salvo' : 'Sem limite');
  } else if (f.dataset.f === 'cartao') {
    const a = +q('fecha').value, b = +q('vence').value;
    if (![a, b].every(x => Number.isInteger(x) && x >= 1 && x <= 31)) return avisarNaFolha(f, 'Os dias vão de 1 a 31.');
    const n = q('cn').value.trim(), id = f.dataset.v;
    if (!n) return avisarNaFolha(f, 'Coloque o nome do cartão.');
    fechar(); mudar(() => { const c = S.cartoes.find(x => x.id === id), novo = { id: id || novoId(), n, fecha: a, vence: b }; if (c) Object.assign(c, novo); else S.cartoes.push(novo); for (const i of S.itens) if (!i.pagoEm && i.f === 'credito') i.venc = vencDe(i); }, 'Cartão salvo');
  } else if (f.dataset.f === 'novacat') {
    const n = q('ncat').value.trim(), t = q('tcat').value;
    if (!n) return avisarNaFolha(f, 'Coloque o nome da categoria.');
    fechar(); mudar(() => { S.cats[t].push({ id: novoId(), n, e: '🏷️' }); }, 'Categoria criada');
  }
});
function avisarNaFolha(f, m) { let p = f.querySelector('.passou-t'); if (!p) { p = document.createElement('p'); p.className = 'passou-t'; p.setAttribute('role', 'alert'); f.append(p); } p.textContent = m; }
addEventListener('storage', e => { if (e.key === CHAVE && !folha.open) { carregar(); desenhar(); } });
// Se o app ficou aberto de um dia para o outro, atualiza.
let diaVisto = hoje();
document.addEventListener('visibilitychange', () => { if (!document.hidden && diaVisto !== hoje()) { if (mes === mesDe(diaVisto)) mes = mesDe(hoje()); diaVisto = hoje(); if (!folha.open) desenhar(); } });

carregar(); lerN();
desenhar();
const jaEntrou = iniciarNuvem();
if (location.hash.includes('d=')) abrirDoLink(); else if (temNuvem() && !jaEntrou) abrirEntrar(); else if (!S.iniciado && !jaEntrou) abrirSaldo(true);
addEventListener('hashchange', () => { if (location.hash.includes('d=')) abrirDoLink(); });
// Versão nova do app: recarrega sozinho, se não houver nada aberto.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!folha.open) location.reload(); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
