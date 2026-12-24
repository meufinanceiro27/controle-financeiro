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
  v: 3, iniciado: false, saldoInicial: 0, saldoData: hoje(), cartoes: [], limites: {}, backup: null, meta: null, guardado: [],
  cats: { s: CATS.s.map(([id, n, e]) => ({ id, n, e })), e: CATS.e.map(([id, n, e]) => ({ id, n, e })) }, series: [], itens: []
});
let S = vazio();

// Confere tudo o que vem de fora (backup) antes de aceitar.
function conferir(o) {
  const D = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, M = /^\d{4}-(0[1-9]|1[0-2])$/, ID = /^[\w-]{1,40}$/;
  const ok = (c) => { if (!c) throw new Error('arquivo inválido'); };
  const int = n => Number.isSafeInteger(n);
  ok(o && [1, 2, 3].includes(o.v) && Array.isArray(o.itens) && Array.isArray(o.series) && o.cats);
  const r = vazio();
  r.iniciado = true;
  ok(int(o.saldoInicial) && D.test(o.saldoData)); r.saldoInicial = o.saldoInicial; r.saldoData = o.saldoData;
  // A versão 1 tinha um cartão só.
  r.cartoes = (o.cartoes || (o.cartao ? [{ id: 'principal', n: 'Cartão', ...o.cartao }] : [])).map(({ id, n, fecha, vence }) => { ok(ID.test(id) && [fecha, vence].every(x => int(x) && x >= 1 && x <= 31)); return { id, n: String(n).slice(0, 30) || 'Cartão', fecha, vence }; });
  for (const t of ['s', 'e']) { ok(Array.isArray(o.cats[t]) && o.cats[t].length); r.cats[t] = o.cats[t].map(c => { ok(ID.test(c.id)); return { id: c.id, n: String(c.n).slice(0, 40), e: String(c.e).slice(0, 8) }; }); }
  for (const [k, v] of Object.entries(o.limites || {})) { ok(ID.test(k) && int(v) && v > 0); r.limites[k] = v; }
  if (o.meta) { ok((o.meta.tipo === 'pct' || o.meta.tipo === 'val') && int(o.meta.v) && o.meta.v > 0); r.meta = { tipo: o.meta.tipo, v: o.meta.v }; }
  r.guardado = (o.guardado || []).map(g => { ok(ID.test(g.id) && D.test(g.data) && int(g.v) && g.v); return { id: g.id, data: g.data, v: g.v, fora: !!g.fora }; });
  const base = x => { ok(ID.test(x.id) && (x.t === 's' || x.t === 'e') && ID.test(x.c) && int(x.v) && x.v > 0 && Object.hasOwn(FORMAS, x.f)); return { id: x.id, t: x.t, d: String(x.d ?? '').slice(0, 80), l: String(x.l ?? '').slice(0, 60), c: x.c, v: x.v, f: x.f, ...(x.f === 'credito' && x.k && ID.test(x.k) ? { k: x.k } : {}), ...(x.cx ? { cx: 1 } : {}) }; };
  r.series = o.series.map(x => { ok(int(x.dia) && x.dia >= 1 && x.dia <= 31 && M.test(x.ini) && M.test(x.ate) && (!x.fim || M.test(x.fim))); return { ...base(x), dia: x.dia, ini: x.ini, ate: x.ate, fim: x.fim || null }; });
  r.itens = o.itens.map(x => {
    ok(D.test(x.data) && D.test(x.venc) && (!x.pagoEm || D.test(x.pagoEm)));
    const i = { ...base(x), data: x.data, venc: x.venc, pagoEm: x.pagoEm || null };
    if (x.serie) { ok(ID.test(x.serie)); i.serie = x.serie; }
    if (x.grupo) { ok(ID.test(x.grupo) && int(x.pi) && int(x.pn)); i.grupo = x.grupo; i.pi = x.pi; i.pn = x.pn; }
    // Antes da versão 3 não existia o Caixa: gasto pago na hora era lançado junto com as contas.
    if (o.v < 3 && i.t === 's' && !i.serie && !i.grupo && i.f !== 'credito' && i.f !== 'boleto' && i.f !== 'loja' && i.pagoEm === i.data) i.cx = 1;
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

/* ---------- telas ---------- */
let aba = 'inicio', mes = mesDe(hoje());
const ic = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  esq: ic('<path d="M15 5l-7 7 7 7"/>'), dir: ic('<path d="M9 5l7 7-7 7"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
  aj: ic('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),
  inicio: ic('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'), caixa: ic('<path d="M4 8V6.5A1.5 1.5 0 0 1 5.5 5H17v3"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M20 12h-4a2 2 0 0 0 0 4h4"/>'),
  contas: ic('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>'), rel: ic('<path d="M5 20v-6M12 20V5M19 20v-9"/>'),
  mais: ic('<path d="M12 5v14M5 12h14"/>'), entra: ic('<path d="M12 4v13M6 11l6 6 6-6M5 21h14"/>'), sai: ic('<path d="M12 18V5M6 11l6-6 6 6M5 21h14"/>'),
  venc: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.5l3.5 2"/>'), cofre: ic('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8V7M12 17v-1.800M7 21v-2M17 21v-2"/>'),
  folha: ic('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'), baixar: ic('<path d="M12 4v11M7 10.500l5 5 5-5M5 20h14"/>'), enviar: ic('<path d="M20 4L10 14M20 4l-6 16-4-6-6-4z"/>')
};
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaSem = d => new Date(d + 'T12:00:00Z').getUTCDay();
const somaDia = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const porExtenso = d => `${DIAS[diaSem(d)]}, ${+d.slice(8)} de ${nomeMes(d)}`;

// Conta é tudo o que tem vencimento. Gasto do dia lançado no Caixa não é conta, a não ser no cartão, que vai para a fatura.
const ehConta = i => i.t === 's' && (!i.cx || i.f === 'credito');
const contasDoMes = m => S.itens.filter(i => ehConta(i) && mesDe(i.venc) === m);
const vencidas = () => S.itens.filter(i => i.t === 's' && !i.pagoEm && i.venc < hoje());
// O que entrou e saiu de verdade entre dois dias, pelo dia em que foi pago ou recebido.
function resumo(ini, fim) {
  const l = S.itens.filter(i => i.pagoEm && i.pagoEm >= ini && i.pagoEm <= fim).sort((a, b) => a.pagoEm.localeCompare(b.pagoEm) || a.id.localeCompare(b.id));
  const E = l.filter(i => i.t === 'e'), G = l.filter(i => i.t === 's'), e = soma(E), s = soma(G);
  return { E, G, D: G.filter(i => !ehConta(i)), C: G.filter(ehConta), K: S.itens.filter(i => i.cx && i.f === 'credito' && i.data >= ini && i.data <= fim), e, s, r: e - s, g: soma(S.guardado.filter(x => !x.fora && x.data >= ini && x.data <= fim)) };
}

function desenhar() {
  if (garantir([mes, `${+hoje().slice(0, 4) + 1}-12`].sort()[1])) salvar();
  const aj = `<button class="fim" data-a="ajustes" aria-label="Ajustes">${I.aj}</button>`;
  $('#topo').innerHTML = aba === 'contas'
    ? `<div class="mes"><button data-a="ant" aria-label="Mês anterior">${I.esq}</button><h1>${mesAno(mes)}</h1><button data-a="prox" aria-label="Próximo mês">${I.dir}</button>${aj}</div>${heroiContas()}`
    : `<div class="mes nome"><h1>${{ inicio: 'Controle Financeiro', caixa: 'Caixa', rel: 'Relatórios' }[aba]}</h1>${aj}</div>${{ inicio: heroiInicio, caixa: heroiCaixa, rel: heroiRel }[aba]()}`;
  $('#tela').innerHTML = { inicio: telaInicio, caixa: telaCaixa, contas: telaContas, rel: telaRel }[aba]();
  $('#abas').innerHTML = [['inicio', 'Início'], ['caixa', 'Caixa'], ['contas', 'Contas'], ['rel', 'Relatórios']].map(([k, n]) => `<button data-a="aba" data-v="${k}" ${aba === k ? 'aria-current="page"' : ''}><span class="ico">${I[k]}</span>${n}</button>`).join('');
}
const entrouSaiu = x => `<div class="es"><div><span>${I.entra}Entrou</span><b class="n">${rs(x.e)}</b></div><div><span>${I.sai}Saiu</span><b class="n">${rs(x.s)}</b></div></div>`;

/* Início: só os valores. */
function heroiInicio() {
  const h = hoje(), x = resumo(h, h);
  return `<button class="heroi" data-a="verdia"><p>Lucro do dia, ${porExtenso(h)}</p><div class="valor n">${rs(x.r)}</div></button>`;
}
function telaInicio() {
  const v = vencidas(), c = contasDoMes(mes), falta = soma(c.filter(i => !i.pagoEm));
  const cartao = (cls, ico, nome, valor, sub, a) => `<button class="cartao ${cls}" data-a="${a}"><span class="chip">${ico}</span><span class="cx"><span class="nm">${nome}</span><b class="n">${valor}</b><span class="sub">${sub}</span></span>${I.dir}</button>`;
  return avisoNuvem() + convite() + avisoSemana() + `<div class="cartoes">
    ${cartao(v.length ? 'ruim' : '', I.venc, 'Vencidos', rs(soma(v)), v.length ? `${v.length} ${v.length > 1 ? 'contas passaram' : 'conta passou'} do dia` : 'Nenhuma conta vencida', 'vervencidas')}
    <div class="cartao mesc">${`<button class="cm" data-a="vermes"><span class="chip">${I.contas}</span><span class="cx"><span class="nm">Contas de ${nomeMes(mes)}</span><b class="n">${rs(soma(c))}</b><span class="sub">${!c.length ? 'Nenhuma conta neste mês' : falta ? `falta pagar ${rs(falta)}` : 'tudo pago'}</span></span></button>`}
      <div class="setas"><button data-a="ant" aria-label="Mês anterior">${I.esq}</button><span>${mesAno(mes)}</span><button data-a="prox" aria-label="Próximo mês">${I.dir}</button></div></div>
    ${cartao('bom', I.cofre, 'Total guardado', rs(totalGuardado()), S.meta && metaDoMes(mesDe(hoje())) ? `${rs(guardadoNoMes(mesDe(hoje())))} de ${rs(metaDoMes(mesDe(hoje())))} neste mês` : 'Toque para guardar ou tirar', 'guardar')}</div>`;
}

/* Caixa: o que entrou e o que saiu hoje. */
function heroiCaixa() {
  const h = hoje(), x = resumo(h, h);
  return `<div class="heroi"><p>Lucro de hoje</p><div class="valor n">${rs(x.r)}</div>${entrouSaiu(x)}
    <button class="linha" data-a="saldo"><span>Tenho agora <b class="n">${rs(saldo())}</b></span><span>Acertar</span></button></div>`;
}
function telaCaixa() {
  const h = hoje(), x = resumo(h, h), l = [...x.E, ...x.G, ...x.K.filter(i => !i.pagoEm)], rec = S.itens.filter(i => i.t === 'e' && !i.pagoEm && i.venc <= noDia(mesDe(h), 31));
  return `<div class="lado acoes"><button class="bt entra" data-a="entrada"><span>${I.entra}</span>Entrada</button><button class="bt sai" data-a="despesa"><span>${I.sai}</span>Despesa</button></div>
    ${rec.length ? `<section><h2>Para receber</h2><div class="lista">${linhasContas(rec)}</div></section>` : ''}
    <section><h2>Movimento de hoje</h2>${l.length ? `<div class="lista">${l.reverse().map(i => linhaItem(i)).join('')}</div>` : '<div class="vazio"><b>Nada lançado hoje</b>Toque em Entrada quando receber e em Despesa quando gastar.</div>'}</section>
    <button class="cartao" data-a="reldia" data-v="${h}"><span class="chip">${I.folha}</span><span class="cx"><span class="nm forte">Relatório do dia</span><span class="sub">${porExtenso(h)}</span></span>${I.dir}</button>`;
}
function linhaItem(i) {
  const c = cat(i.t, i.c), h = hoje(), dia = i.pagoEm && i.pagoEm !== i.venc && ehConta(i) ? `vencimento ${dm(i.venc)}` : !i.pagoEm ? `vence ${dm(i.venc)}` : '';
  const sub = [i.d || i.l ? c.n : '', i.d ? i.l : '', i.f === 'credito' && S.cartoes.length ? 'cartão ' + cartaoDe(i.k).n : FORMAS[i.f], i.pn ? `parcela ${i.pi} de ${i.pn}` : '', dia].filter(Boolean).join(', ');
  const est = i.pagoEm ? '' : i.t === 'e' ? 'a receber' : i.f === 'credito' ? 'na fatura' : i.venc < h ? 'vencida' : 'a pagar';
  return `<button class="item" data-a="editar" data-v="${esc(i.id)}"><span class="emo">${esc(c.e)}</span><span class="txt"><b>${esc(titulo(i))}</b><span class="sub">${esc(sub)}</span></span>
    <span class="val n ${i.t}">${i.t === 'e' ? '+ ' : ''}${rs(i.v)}${est ? `<small>${est}</small>` : ''}</span></button>`;
}

/* Contas */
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
const linhasContas = l => agrupar(l).map(g => g.x
  ? `<div class="par"><button class="item" data-a="fatura" data-v="${esc(g.k)}"><span class="emo">💳</span><span class="txt"><b>${esc(nomeFat(g.k))}</b><span class="sub">vence ${dm(g.venc)}, ${g.x.length} ${g.x.length > 1 ? 'compras' : 'compra'}</span><b class="n">${rs(soma(g.x))}</b></span></button><button class="mini" data-a="pagarfat" data-v="${esc(g.k)}">Paguei</button></div>`
  : `<div class="par"><button class="item" data-a="editar" data-v="${esc(g.i.id)}"><span class="emo">${esc(cat(g.i.t, g.i.c).e)}</span><span class="txt"><b>${esc(titulo(g.i))}</b><span class="sub">${g.i.t === 's' ? 'vence' : 'previsto'} ${dm(g.i.venc)}${g.i.pn ? `, parcela ${g.i.pi} de ${g.i.pn}` : ''}</span><b class="n">${rs(g.i.v)}</b></span></button><button class="mini" data-a="pagar" data-v="${esc(g.i.id)}">${g.i.t === 's' ? 'Paguei' : 'Recebi'}</button></div>`).join('');
const blocoContas = (n, l, cls = '') => l.length ? `<section class="${cls}"><div class="dia"><h2>${n}</h2><b class="n">${rs(soma(l))}</b></div><div class="lista">${linhasContas(l)}</div></section>` : '';
const blocoPagas = (n, l) => l.length ? `<section><div class="dia"><h2>${n}</h2><b class="n">${rs(soma(l))}</b></div><div class="lista">${l.map(i => linhaItem(i)).join('')}</div></section>` : '';
function heroiContas() {
  const l = contasDoMes(mes), pago = soma(l.filter(i => i.pagoEm)), t = soma(l);
  return `<div class="heroi"><p>Total de contas do mês</p><div class="valor n">${rs(t)}</div>${t ? `<div class="prog"><i style="width:${pago / t * 100}%"></i></div>` : ''}
    <div class="linha fixa"><span>Paguei <b class="n">${rs(pago)}</b></span><span>Falta <b class="n">${rs(t - pago)}</b></span></div></div>`;
}
function telaContas() {
  const h = hoje(), l = contasDoMes(mes);
  let o = `<button class="bt cheio" data-a="novaconta"><span>${I.mais}</span>Nova conta</button>` + blocoContas('Vencidas', vencidas(), 'ruim')
    + blocoContas(`A pagar em ${nomeMes(mes)}`, l.filter(i => !i.pagoEm && i.venc >= h)) + blocoPagas(`Pagas de ${nomeMes(mes)}`, l.filter(i => i.pagoEm));
  if (!l.length && !vencidas().length) o += `<div class="vazio"><b>Nenhuma conta em ${nomeMes(mes)}</b>Toque em Nova conta para colocar uma conta ou um parcelamento.</div>`;
  o += blocoParcelas();
  const fx = S.series.filter(s => !s.fim || s.fim >= mesDe(h)), t = x => soma(fx.filter(s => s.t === x));
  if (fx.length) o += `<section><h2>Contas de todo mês</h2><div class="lista">${fx.sort((a, b) => a.dia - b.dia).map(s => `<button class="item" data-a="serie" data-v="${esc(s.id)}"><span class="emo">${esc(cat(s.t, s.c).e)}</span><span class="txt"><b>${esc(titulo(s))}</b><span class="sub">${s.f === 'credito' && S.cartoes.length ? 'cartão ' + esc(cartaoDe(s.k).n) : `todo dia ${s.dia}`}</span></span><span class="val n ${s.t}">${s.t === 'e' ? '+ ' : ''}${rs(s.v)}</span></button>`).join('')}</div>
      <p class="sub nota">Por mês: saem ${rs(t('s'))}${t('e') ? ` e entram ${rs(t('e'))}` : ''}.</p></section>`;
  return o;
}
// Parcelamentos que ainda têm parcela aberta.
function blocoParcelas() {
  const g = {}; for (const i of S.itens) if (i.grupo) (g[i.grupo] ||= []).push(i);
  const l = Object.values(g).map(x => x.filter(i => !i.pagoEm).sort((a, b) => a.pi - b.pi)).filter(ab => ab.length);
  return l.length ? `<section><div class="dia"><h2>Parcelamentos</h2><b class="n">${rs(l.reduce((a, ab) => a + soma(ab), 0))}</b></div><div class="lista">${l.map(ab => { const i = ab[0]; return `<button class="item" data-a="editar" data-v="${esc(i.id)}"><span class="emo">${esc(cat('s', i.c).e)}</span><span class="txt"><b>${esc(titulo(i))}</b><span class="sub">${ab.length === 1 ? 'falta 1 parcela' : `faltam ${ab.length} parcelas`} de ${i.pn}, termina em ${nomeMes(ab.at(-1).venc)} de ${ab.at(-1).venc.slice(0, 4)}</span><span class="barra"><i style="width:${(i.pn - ab.length) / i.pn * 100}%"></i></span></span><span class="val n">${rs(i.v)}<small>por mês</small></span></button>`; }).join('')}</div></section>` : '';
}
function porCampo(l, f) { const m = {}; for (const i of l) { const k = f(i); if (k) m[k] = (m[k] || 0) + i.v; } return Object.entries(m).sort((a, b) => b[1] - a[1]); }
const porLoja = G => { const nomes = {}; return porCampo(G, i => { const k = (i.l || '').trim().toLowerCase(); if (k) nomes[k] ||= i.l.trim(); return k; }).map(([k, v]) => [nomes[k], v]); };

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
const pil = (l, campo, val, cls = 'pilulas') => `<div class="${cls}">${l.map(([k, n]) => `<button type="button" class="pilula" data-a="campo" data-c="${campo}" data-v="${esc(k)}" aria-pressed="${String(val) === String(k)}">${esc(n)}</button>`).join('')}</div>`;
// Caixa: entrou ou saiu dinheiro num dia.
function abrirCaixa(t, i) {
  F = i ? { modo: 'caixa', id: i.id, t: i.t, c: i.c, f: i.f, k: cartaoDe(i.k)?.id, v: i.v, d: i.d, l: i.l || '', data: i.f === 'credito' ? i.data : i.pagoEm || i.data }
    : { modo: 'caixa', t, c: '', f: 'pix', k: S.cartoes[0]?.id, v: 0, d: '', l: '', data: hoje() };
  desenharForm(); if (!i) $('#v').focus();
}
// Contas: algo que vence, em parcelas ou todo mês.
function abrirConta() {
  F = { modo: 'conta', t: 's', c: '', f: 'boleto', k: S.cartoes[0]?.id, v: 0, d: '', l: '', data: hoje(), rep: 'parc', n: 1, tv: 'total', pago: false };
  desenharForm(); $('#d').focus();
}
function abrirItem(i) {
  F = { modo: 'item', id: i.id, t: i.t, c: i.c, f: i.f, k: cartaoDe(i.k)?.id, v: i.v, d: i.d, l: i.l || '', data: i.data, pago: !!i.pagoEm, pg: i.pagoEm || hoje(), n: i.pn || 1, pn: i.pn, pi: i.pi, serie: i.serie, grupo: i.serie || i.grupo, todas: false };
  desenharForm();
}
function abrirSerie(s) {
  F = { modo: 'serie', id: s.id, t: s.t, c: s.c, f: s.f, k: cartaoDe(s.k)?.id, v: s.v, d: s.d, l: s.l || '', dia: s.dia };
  desenharForm();
}
function lerForm() {
  const g = id => folha.querySelector('#' + id);
  if (g('v')) F.v = cent(g('v').value);
  for (const k of ['d', 'l']) if (g(k)) F[k] = g(k).value.trim();
  for (const k of ['data', 'pg']) if (g(k)) F[k] = g(k).value;
  if (g('dia')) F.dia = +g('dia').value;
  for (const k of ['pago', 'todas']) if (g(k)) F[k] = g(k).checked;
  if (g('fecha')) { F.fecha = +g('fecha').value; F.vence = +g('vence').value; }
}
function desenharForm() {
  const { modo } = F, cx = modo === 'caixa', cred = F.f === 'credito' && F.t === 's', ent = F.t === 'e', novo = modo === 'conta' || (cx && !F.id);
  const tit = cx ? (F.id ? 'Editar ' : 'Nova ') + (ent ? 'entrada' : 'despesa') : { conta: 'Nova conta', serie: 'Conta de todo mês', item: ent ? 'Editar entrada' : 'Editar conta' }[modo];
  const lojas = [...new Set(S.itens.map(i => i.l).filter(Boolean))].slice(-60), chk = (id, v, n) => `<label class="check"><input id="${id}" type="checkbox" ${v ? 'checked' : ''}><span>${n}</span></label>`;
  const formas = Object.entries(FORMAS).filter(([k]) => ent ? k !== 'credito' && k !== 'loja' : cx ? !['loja', 'boleto'].includes(k) || k === F.f : true);
  const parcelas = modo === 'conta' ? F.rep === 'parc' : modo === 'item' && !F.serie && !ent;
  const ns = Array.from({ length: 12 }, (_, k) => [k + 1, `${k + 1}x`]); if (F.pn > 12) ns.push([F.pn, `${F.pn}x`]);
  const nome = `<label class="c"><span>${cx ? 'Descrição (se quiser)' : 'Nome da conta'}</span><input id="d" maxlength="80" autocomplete="off" placeholder="${cx ? (ent ? 'Ex.: serviço para cliente' : 'Ex.: almoço') : 'Ex.: Roupa'}" value="${esc(F.d)}"></label>`;
  const rotV = modo === 'conta' ? (F.rep === 'mes' ? 'Valor por mês' : F.n > 1 && F.tv === 'parc' ? 'Valor de cada parcela' : 'Valor total') : F.pn ? 'Valor da parcela' : 'Valor';
  abrirManter(`<form novalidate class="${ent ? 'fe' : cx ? 'fs' : ''}">${cab(tit)}${cx ? '' : nome}
    ${modo === 'conta' ? `<div class="troca">${[['parc', 'Parcelas'], ['mes', 'Todo mês']].map(([k, n]) => `<button type="button" data-a="campo" data-c="rep" data-v="${k}" aria-pressed="${F.rep === k}">${n}</button>`).join('')}</div>` : ''}
    <label class="c"><span>${rotV}</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(F.v)}"></label>
    ${parcelas ? `<fieldset><legend>Número de parcelas</legend>${pil(ns, 'n', F.n, 'grade')}</fieldset>` : ''}
    ${modo === 'conta' && F.rep === 'parc' && F.n > 1 ? `<fieldset><legend>O valor que coloquei é</legend>${pil([['total', 'O total'], ['parc', 'De cada parcela']], 'tv', F.tv)}</fieldset>` : ''}
    ${parcelas ? '<p class="dica" id="dparc"></p>' : ''}
    ${cx ? nome : ''}
    <fieldset><legend>Categoria</legend>${pil(S.cats[F.t].map(c => [c.id, `${c.e} ${c.n}`]), 'c', F.c)}</fieldset>
    <fieldset><legend>${ent ? 'Como recebi' : cx ? 'Como paguei' : 'Como vou pagar'}</legend>${pil(formas, 'f', F.f)}</fieldset>
    ${cred && S.cartoes.length > 1 ? `<fieldset><legend>Qual cartão?</legend>${pil(S.cartoes.map(c => [c.id, c.n]), 'k', F.k)}</fieldset>` : ''}
    ${cred && !S.cartoes.length ? `<div class="dica">Para saber em qual fatura a compra entra, informe uma vez só:<div class="lado" style="margin-top:10px"><label class="c"><span>Dia que fecha</span><input id="fecha" type="number" inputmode="numeric" min="1" max="31" value="${F.fecha || ''}"></label><label class="c"><span>Dia que vence</span><input id="vence" type="number" inputmode="numeric" min="1" max="31" value="${F.vence || ''}"></label></div></div>` : ''}
    ${modo === 'serie' ? `<label class="c"><span>Dia do mês</span><input id="dia" type="number" inputmode="numeric" min="1" max="31" value="${F.dia}"></label>`
      : `<label class="c"><span>${cred ? 'Dia da compra' : cx ? 'Dia' : modo === 'conta' && (F.n > 1 || F.rep === 'mes') ? 'Dia que vence a primeira' : ent ? 'Dia previsto' : 'Dia que vence'}</span><input id="data" type="date" value="${esc(F.data)}"></label>`}
    ${cred && modo !== 'serie' ? '<p class="dica" id="dfat"></p>' : ''}
    ${ent ? '' : `<label class="c"><span>Loja ou lugar (se quiser)</span><input id="l" maxlength="60" autocomplete="off" list="lojas" value="${esc(F.l)}"><datalist id="lojas">${lojas.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`}
    ${modo === 'conta' && !cred ? chk('pago', F.pago, F.rep === 'parc' && F.n === 1 ? 'Já paguei' : 'Já paguei a primeira') : ''}
    ${modo === 'item' ? chk('pago', F.pago, ent ? 'Já recebi' : 'Já paguei') + (F.pago ? `<label class="c"><span>${ent ? 'Recebi' : 'Paguei'} no dia</span><input id="pg" type="date" value="${esc(F.pg)}"></label>` : '') : ''}
    ${modo === 'item' && F.grupo && (F.serie || F.pi < F.pn) ? chk('todas', F.todas, F.serie ? 'Mudar também os próximos meses' : 'Mudar também as próximas parcelas') : ''}
    <p id="erro" class="passou-t" role="alert"></p>
    ${modo === 'serie' ? '<p class="dica">A mudança vale deste mês em diante, para o que ainda não foi pago.</p>' : ''}
    <button class="pri ${ent ? 'pe' : cx ? 'ps' : ''}" type="submit">${novo ? (cx ? (ent ? 'Lançar entrada' : 'Lançar despesa') : 'Adicionar conta') : 'Salvar'}</button>
    ${modo === 'serie' ? `<button type="button" class="sec perigo" data-a="pararserie" data-v="${esc(F.id)}">Parar de repetir</button>` : ''}
    ${F.id && modo !== 'serie' ? `<button type="button" class="sec perigo" data-a="apagar" data-v="${esc(F.id)}">${F.grupo ? (F.serie ? 'Apagar só deste mês' : 'Apagar só esta parcela') : 'Apagar'}</button>${F.serie ? `<button type="button" class="sec perigo" data-a="apagarprox" data-v="${esc(F.id)}">Apagar esta e as próximas</button>` : F.grupo ? `<button type="button" class="sec perigo" data-a="apagartudo" data-v="${esc(F.id)}">Apagar a conta inteira</button>` : ''}` : ''}</form>`);
  dicas();
}
function abrirManter(html) { const y = folha.scrollTop; abrir(html); folha.scrollTop = y; }
// Valor de cada parcela; a primeira leva os centavos que sobram.
function dividir() { if (F.tv === 'parc' || F.n === 1) return [F.v, F.v]; const c = Math.floor(F.v / F.n); return [F.v - c * (F.n - 1), c]; }
function dicas() {
  const a = $('#dparc'), b = $('#dfat');
  if (a && F.modo === 'conta') {
    const [p, c] = dividir(), prim = F.data && vencDe({ t: 's', f: F.f, k: F.k, data: F.data });
    a.textContent = !F.v || !F.data ? 'Coloque o valor e escolha de 1 a 12 parcelas.' : F.n === 1 ? `1 parcela de ${rs(F.v)}, vence ${dm(prim)}.`
      : `${F.n} parcelas de ${rs(c)}${p !== c ? ` (a primeira de ${rs(p)})` : ''}. Total ${rs(p + c * (F.n - 1))}, de ${dm(prim)} até ${dm(noDia(somaMes(mesDe(prim), F.n - 1), +prim.slice(8)))}/${somaMes(mesDe(prim), F.n - 1).slice(0, 4)}.`;
  } else if (a) {
    const era = F.pn || 1;
    a.textContent = F.n > era ? `Vai criar mais ${F.n - era} ${F.n - era > 1 ? 'parcelas' : 'parcela'} de ${rs(F.v)}.` : F.n < era ? `Vai apagar as parcelas depois da ${F.n}ª.` : F.pn ? `Esta é a parcela ${F.pi} de ${F.pn}.` : 'Conta de uma parcela só.';
  }
  if (b) b.textContent = F.data ? `Entra na fatura que vence em ${dm(vencFatura(F.data, F.k))}. Quando pagar a fatura, marque em Contas; não lance a fatura de novo.` : '';
}
function salvarForm() {
  lerForm();
  const erro = m => { $('#erro').textContent = m; $('#erro').scrollIntoView({ block: 'center' }); };
  const h = hoje(), D = /^20\d\d-\d\d-\d\d$/, cred = F.f === 'credito' && F.t === 's', d31 = x => Number.isInteger(x) && x >= 1 && x <= 31, { modo } = F;
  if (modo === 'conta' && !F.d) return erro('Coloque o nome da conta.');
  if (!F.v) return erro('Coloque o valor.');
  if (!F.c) return erro('Escolha a categoria.');
  if (modo === 'serie' ? !d31(F.dia) : !D.test(F.data)) return erro(modo === 'serie' ? 'O dia vai de 1 a 31.' : 'Coloque o dia.');
  if (modo === 'caixa' && F.data > h) return erro('O dia não pode ser depois de hoje. Para algo que ainda vai vencer, use Contas.');
  if (modo === 'item' && F.pago && (!D.test(F.pg) || F.pg > h)) return erro('Confira o dia do pagamento. Ele não pode ser depois de hoje.');
  if (cred && !S.cartoes.length && !(d31(F.fecha) && d31(F.vence))) return erro('Coloque o dia que o cartão fecha e o dia que vence.');
  if (modo === 'conta' && F.rep === 'parc' && F.v < F.n) return erro('O valor é pequeno demais para dividir.');
  const eu = modo === 'item' && S.itens.find(x => x.id === F.id), irmas = eu?.grupo ? S.itens.filter(i => i.grupo === eu.grupo) : eu ? [eu] : [];
  if (eu && F.n < (eu.pn || 1) && (F.n < eu.pi || irmas.some(i => i.pi > F.n && i.pagoEm))) return erro('Não dá para diminuir tanto: já tem parcela paga depois dessa.');
  let msg = 'Salvo';
  const fez = mudar(() => {
    if (cred && !S.cartoes.length) { S.cartoes.push({ id: 'principal', n: 'Cartão', fecha: F.fecha, vence: F.vence }); F.k = 'principal'; }
    const base = { t: F.t, c: F.c, f: F.f, k: cred ? cartaoDe(F.k).id : undefined, d: F.d, l: F.t === 's' ? F.l : '' };
    if (modo === 'caixa') {
      let i = S.itens.find(x => x.id === F.id); const eraCred = i?.f === 'credito';
      if (!i) S.itens.push(i = { id: novoId() });
      Object.assign(i, base, { v: F.v, data: F.data, cx: 1 }); i.venc = vencDe(i);
      i.pagoEm = cred ? (eraCred ? i.pagoEm : null) : F.data;
      msg = F.id ? 'Salvo' : cred ? `Foi para a fatura de ${dm(i.venc)}` : F.t === 'e' ? 'Entrada lançada' : 'Despesa lançada';
    } else if (modo === 'conta') {
      const pagoEm = i => i.venc < h ? i.venc : h;
      if (F.rep === 'mes') {
        const m = mesDe(F.data), s = { id: novoId(), ...base, v: F.v, dia: +F.data.slice(8), ini: m, ate: somaMes(m, -1), fim: null }, ate = `${+h.slice(0, 4) + 1}-12`;
        S.series.push(s); garantir(m > ate ? m : ate);
        const i = S.itens.find(x => x.serie === s.id && x.data === F.data); if (F.pago && !cred) i.pagoEm = pagoEm(i);
        msg = 'Conta de todo mês adicionada';
      } else {
        const [prim, cada] = dividir(), grupo = novoId();
        for (let k = 1; k <= F.n; k++) {
          const i = { id: novoId(), ...base, v: k === 1 ? prim : cada, data: cred || k === 1 ? F.data : noDia(somaMes(mesDe(F.data), k - 1), +F.data.slice(8)), venc: '', pagoEm: null };
          if (F.n > 1) { i.grupo = grupo; i.pi = k; i.pn = F.n; }
          i.venc = vencDe(i); if (k === 1 && F.pago && !cred) i.pagoEm = pagoEm(i);
          S.itens.push(i); if (k === 1) mes = mesDe(i.venc);
        }
        msg = F.n > 1 ? `Conta adicionada em ${F.n} parcelas` : 'Conta adicionada';
      }
    } else if (modo === 'item') {
      const i = eu, dia = +F.data.slice(8), outra = (j, n) => { Object.assign(j, base, { v: F.v, data: cred ? F.data : noDia(somaMes(mesDe(F.data), n), dia) }); };
      if (!F.serie && F.n !== (i.pn || 1)) {
        const era = i.pn || 1;
        if (!i.grupo) { i.grupo = novoId(); i.pi = 1; }
        S.itens = S.itens.filter(j => j.grupo !== i.grupo || j.pi <= F.n);
        for (let k = era + 1; k <= F.n; k++) { const j = { id: novoId(), venc: '', pagoEm: null, grupo: i.grupo, pi: k, pn: F.n }; outra(j, k - i.pi); j.venc = vencDe(j); S.itens.push(j); }
        for (const j of S.itens) if (j.grupo === i.grupo) j.pn = F.n;
        if (F.n === 1) { delete i.grupo; delete i.pi; delete i.pn; }
      }
      Object.assign(i, base, { v: F.v, data: F.data }); i.venc = vencDe(i); i.pagoEm = F.pago ? F.pg : null;
      if (F.todas && i.grupo) for (const j of S.itens) if (j.grupo === i.grupo && j.pi > i.pi && !j.pagoEm) { outra(j, j.pi - i.pi); j.venc = vencDe(j); }
      if (F.todas && i.serie) {
        const s = S.series.find(x => x.id === i.serie); if (s) Object.assign(s, base, { v: F.v, dia });
        for (const j of S.itens) if (j.serie === i.serie && j.data > i.data && j !== i && !j.pagoEm) { Object.assign(j, base, { v: F.v, data: noDia(mesDe(j.data), dia) }); j.venc = vencDe(j); }
      }
    } else {
      const s = S.series.find(x => x.id === F.id), m = mesDe(h);
      Object.assign(s, base, { v: F.v, dia: F.dia });
      for (const i of S.itens) if (i.serie === s.id && !i.pagoEm && mesDe(i.data) >= m) { Object.assign(i, base, { v: F.v, data: noDia(mesDe(i.data), F.dia) }); i.venc = vencDe(i); }
    }
  }, 'Salvo');
  if (fez) { $('#aviso span').textContent = msg; fechar(); }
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
    <form data-f="meta" style="padding:0" novalidate><h2 style="margin:0">Quanto guardar todo mês</h2><p class="sub">O Início mostra quanto dessa meta você já guardou. Deixe vazio para não ter meta.</p>
      <div class="lado"><input id="mv" inputmode="numeric" aria-label="Quanto guardar" placeholder="Ex.: 10" autocomplete="off" value="${m ? (m.tipo === 'pct' ? m.v : Math.round(m.v / 100)) : ''}"><select id="mt" aria-label="Tipo"><option value="pct">% do que entrar</option><option value="val" ${m?.tipo === 'val' ? 'selected' : ''}>reais por mês</option></select></div><button class="sec">Salvar meta</button></form>
    ${l.length ? `<h2 style="margin:4px 0 -8px">Histórico</h2><div class="lista">${l.map(g => `<div class="par"><div class="item"><span class="txt"><b>${g.v < 0 ? 'Tirei' : 'Guardei'} ${rs(Math.abs(g.v))}</b><span class="sub">${dm(g.data)}/${g.data.slice(0, 4)}${g.fora ? ', já estava guardado' : ''}</span></span></div><button class="mini" data-a="apagarg" data-v="${esc(g.id)}">Apagar</button></div>`).join('')}</div>` : ''}</div>`);
}
function abrirCat(id) {
  const c = cat('s', id), l = resumo(...periodo()).G.filter(i => i.c === id).reverse();
  abrir(`<form data-f="limite" data-v="${esc(id)}" novalidate>${cab(`${esc(c.e)} ${esc(c.n)}`)}
    <label class="c"><span>Limite por mês (deixe zero para não ter)</span><input id="v" class="grande" inputmode="numeric" autocomplete="off" value="${rs(S.limites[id] || 0)}"></label><button class="pri">Salvar limite</button>
    ${l.length ? `<h2 style="margin:8px 0 -8px">Gastos: ${nomePeriodo(...periodo())}</h2><div class="lista">${l.map(i => linhaItem(i)).join('')}</div>` : ''}</form>`);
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
  ...acoesRel,
  aba: v => { aba = v; if (v !== 'rel') mes = mesDe(hoje()); desenhar(); scrollTo(0, 0); }, guardar: abrirGuardar,
  apagarg: v => { fechar(); mudar(() => { S.guardado = S.guardado.filter(g => g.id !== v); }, 'Apagado'); },
  ant: () => { if (mes > '2020-01') mes = somaMes(mes, -1); desenhar(); }, prox: () => { if (mes < `${+hoje().slice(0, 4) + 5}-12`) mes = somaMes(mes, 1); desenhar(); },
  entrada: () => abrirCaixa('e'), despesa: () => abrirCaixa('s'), novaconta: abrirConta,
  vervencidas: () => acoes.aba('contas'), vermes: () => { const m = mes; aba = 'contas'; mes = m; desenhar(); scrollTo(0, 0); },
  fechar, ajustes: abrirAjustes, saldo: () => abrirSaldo(false), cat: abrirCat, backup, colar: abrirColar, entrar: abrirEntrar, sair, ligaravisos: ligarAvisos, testaraviso: testarAviso, desligaravisos: desligarAvisos, restaurar: () => $('#arq').click(),
  juntar: () => { const n = recebido; let q = 0; fechar(); if (mudar(() => { q = juntar(n); }, 'Pronto')) $('#aviso span').textContent = q ? `${q} lançamentos acrescentados` : 'Você já tinha tudo desse arquivo'; },
  trocar: () => { const n = recebido; fechar(); mudar(() => { S = n; }, 'Pronto, suas contas estão no app'); navigator.storage?.persist?.(); },
  editar: v => { const i = S.itens.find(x => x.id === v); if (i.cx || (i.t === 'e' && i.pagoEm && !i.serie)) abrirCaixa(i.t, i); else abrirItem(i); }, serie: v => abrirSerie(S.series.find(s => s.id === v)),
  pagar: v => { const i = S.itens.find(x => x.id === v); mudar(() => { i.pagoEm = hoje(); }, i.t === 's' ? 'Marcado como pago' : 'Marcado como recebido'); },
  pagarfat: v => mudar(() => { for (const i of daFatura(v)) i.pagoEm = hoje(); }, 'Fatura marcada como paga'),
  fatura: v => { const l = daFatura(v); abrir(`<div class="corpo">${cab(`${esc(nomeFat(v))}, ${dm(v)}`)}<div class="lista">${l.map(i => linhaItem(i)).join('')}</div></div>`); },
  campo: (v, b) => {
    lerForm(); const c = b.dataset.c; F[c] = c === 'n' ? +v : v;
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
  apagartudo: v => { const g = S.itens.find(i => i.id === v).grupo; fechar(); mudar(() => { S.itens = S.itens.filter(i => i.grupo !== g || i.pagoEm); }, 'Conta apagada'); },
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
  if (F && folha.querySelector('form:not([data-f])')) {
    lerForm(); if (t.id === 'pago' && F.modo === 'item') return desenharForm();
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
document.addEventListener('visibilitychange', () => { if (!document.hidden && diaVisto !== hoje()) { if (mes === mesDe(diaVisto)) mes = mesDe(hoje()); if (R.d === diaVisto) R.d = hoje(); diaVisto = hoje(); if (!folha.open) desenhar(); } });

carregar(); lerN();
desenhar();
const jaEntrou = iniciarNuvem();
if (location.hash.includes('d=')) abrirDoLink(); else if (temNuvem() && !jaEntrou) abrirEntrar(); else if (!S.iniciado && !jaEntrou) abrirSaldo(true);
// Toque no aviso de domingo: abre a semana e baixa o relatório.
function abrirSemana() { if (location.hash !== '#semana') return; history.replaceState(null, '', location.pathname); if (S.iniciado) irRel('resumo', 'semana', diaSem(hoje()) === 0 ? hoje() : somaDia(segunda(hoje()), -1)); }
addEventListener('hashchange', () => { if (location.hash.includes('d=')) abrirDoLink(); abrirSemana(); });
abrirSemana();
const verSemana = () => (logado() ? sincronizar() : Promise.resolve(true)).then(() => { if (!folha.open) desenhar(); baixarSemana(); });
verSemana(); document.addEventListener('visibilitychange', () => { if (!document.hidden) verSemana(); });
// Versão nova do app: recarrega sozinho, se não houver nada aberto.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!folha.open) location.reload(); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
