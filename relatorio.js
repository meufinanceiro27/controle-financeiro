'use strict';
// Relatórios: resumo, entradas, gastos e contas a pagar por dia, semana, mês, ano ou dias escolhidos, com PDF.
const R = { tipo: 'resumo', modo: 'dia', d: null, ini: null, fim: null };
const TIPOS = [['resumo', 'Resumo'], ['entradas', 'Entradas'], ['gastos', 'Gastos'], ['contas', 'Contas']];
const MODOS = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano'], ['per', 'Escolher']];
// A semana vai de segunda a domingo.
const segunda = d => somaDia(d, -((diaSem(d) + 6) % 7));
function periodo(modo = R.modo, d = R.d ||= hoje()) {
  if (modo === 'dia') return [d, d];
  if (modo === 'semana') return [segunda(d), somaDia(segunda(d), 6)];
  if (modo === 'mes') return [mesDe(d) + '-01', noDia(mesDe(d), 31)];
  if (modo === 'ano') return [d.slice(0, 4) + '-01-01', d.slice(0, 4) + '-12-31'];
  return [R.ini || d, R.fim || d];
}
const dma = d => `${dm(d)}/${d.slice(0, 4)}`;
function nomePeriodo(ini, fim) {
  if (ini === fim) return (ini === hoje() ? 'Hoje, ' : '') + `${DIAS[diaSem(ini)]}, ${dma(ini)}`;
  if (ini.slice(8) === '01' && fim === noDia(mesDe(ini), 31)) return mesAno(mesDe(ini));
  if (ini.slice(5) === '01-01' && fim === ini.slice(0, 4) + '-12-31') return 'Ano de ' + ini.slice(0, 4);
  return `${dma(ini)} a ${dma(fim)}`;
}
const contasEntre = (ini, fim) => S.itens.filter(i => ehConta(i) && i.venc >= ini && i.venc <= fim).sort((a, b) => a.venc.localeCompare(b.venc));

function heroiRel() {
  const [ini, fim] = periodo(), x = resumo(ini, fim);
  let n, v, resto = '';
  if (R.tipo === 'entradas') [n, v] = ['Total de entradas', x.e];
  else if (R.tipo === 'gastos') [n, v] = ['Total de gastos', x.s];
  else if (R.tipo === 'contas') { const l = contasEntre(ini, fim), t = soma(l), p = soma(l.filter(i => i.pagoEm)); [n, v] = ['Contas a pagar no período', t]; resto = `<div class="linha fixa"><span>Paguei <b class="n">${rs(p)}</b></span><span>Falta <b class="n">${rs(t - p)}</b></span></div>`; }
  else { [n, v] = ['Lucro', x.r]; resto = entrouSaiu(x); }
  const setas = R.modo !== 'per';
  return `<div class="pilulas claras">${TIPOS.map(([k, t]) => `<button class="pilula" data-a="rtipo" data-v="${k}" aria-pressed="${R.tipo === k}">${t}</button>`).join('')}</div>
    <div class="heroi"><p>${n}</p><div class="valor n">${rs(v)}</div>${resto}</div>
    <div class="modos">${MODOS.map(([k, t]) => `<button data-a="rmodo" data-v="${k}" aria-pressed="${R.modo === k}">${t}</button>`).join('')}</div>
    <div class="per">${setas ? `<button data-a="rant" aria-label="Voltar">${I.esq}</button>` : ''}<button class="cal" data-a="calendario">${I.contas}<span>${nomePeriodo(ini, fim)}</span></button>${setas ? `<button data-a="rprox" aria-label="Avançar">${I.dir}</button>` : ''}</div>`;
}
function telaRel() {
  const [ini, fim] = periodo();
  return avisoSemana() + { resumo: corpoResumo, entradas: corpoEntradas, gastos: corpoGastos, contas: corpoContas }[R.tipo](ini, fim) + botoesPdf(ini, fim);
}
const botoesPdf = (ini, fim) => `<div class="lado"><button class="bt cheio" data-a="pdf" data-v="${ini}|${fim}"><span>${I.baixar}</span>Baixar PDF</button><button class="bt leve" data-a="enviarpdf" data-v="${ini}|${fim}"><span>${I.enviar}</span>Enviar</button></div>`;
const lista = (n, l) => l.length ? `<section><div class="dia"><h2>${n}</h2><b class="n">${rs(soma(l))}</b></div><div class="lista">${l.map(i => linhaItem(i)).join('')}</div></section>` : '';
const barras = (n, l, tot) => l.length ? `<section><h2>${n}</h2><div class="lista">${l.map(([t, v, a]) => `<${a ? `button data-a="cat" data-v="${esc(a)}"` : 'div'} class="cat"><span class="t"><b>${esc(t)}</b><b class="n">${rs(v)}</b></span><span class="barra"><i style="width:${v / (l[0][1] || 1) * 100}%"></i></span><span class="sub">${Math.round(v / (tot || 1) * 100)}%${a && S.limites[a] && R.modo === 'mes' ? `, ${v > S.limites[a] ? `<span class="passou-t">passou ${rs(v - S.limites[a])} do limite</span>` : `ainda pode ${rs(S.limites[a] - v)}`}` : ''}</span></${a ? 'button' : 'div'}>`).join('')}</div></section>` : '';
const vazioRel = t => `<div class="vazio"><b>${t}</b>Escolha outros dias no calendário.</div>`;
function corpoResumo(ini, fim) {
  const x = resumo(ini, fim);
  if (!x.E.length && !x.G.length && !x.K.length && !x.g) return vazioRel('Nada lançado neste período');
  const varios = ini !== fim, guard = x.g ? `<p class="dica">${x.g > 0 ? 'Guardei' : 'Tirei do guardado'} ${rs(Math.abs(x.g))} neste período.</p>` : '';
  if (difDias(ini, fim) > 31) return graficoMeses(ini, fim) + guard;
  return guard + (varios ? diaADia(ini, fim) : '') + lista('Entradas', x.E) + lista('Despesas', x.D) + lista('Contas pagas', x.C) + lista('No cartão, entra na fatura', x.K);
}
function porDia(ini, fim) {
  const m = {};
  for (const i of S.itens) if (i.pagoEm && i.pagoEm >= ini && i.pagoEm <= fim) (m[i.pagoEm] ||= { e: 0, s: 0 })[i.t] += i.v;
  return Object.entries(m).sort(([a], [b]) => b.localeCompare(a));
}
const diaADia = (ini, fim) => `<section><h2>Relatório de cada dia</h2><div class="lista">${porDia(ini, fim).map(([d, x]) => `<button class="item" data-a="reldia" data-v="${d}"><span class="txt"><b>${DIAS[diaSem(d)]}, ${dm(d)}</b><span class="sub">entrou ${rs(x.e)}, saiu ${rs(x.s)}</span></span><span class="val n ${x.e < x.s ? 'passou-t' : 'e'}">${rs(x.e - x.s)}</span></button>`).join('')}</div></section>`;
function mesesEntre(ini, fim) { const l = []; for (let m = mesDe(ini); m <= mesDe(fim); m = somaMes(m, 1)) { const a = m + '-01' < ini ? ini : m + '-01', b = noDia(m, 31) > fim ? fim : noDia(m, 31); l.push({ m, a, b, ...resumo(a, b) }); } return l; }
function graficoMeses(ini, fim) {
  const d = mesesEntre(ini, fim), max = Math.max(1, ...d.map(x => Math.max(x.e, x.s))), alt = v => v ? `height:max(2px,${v / max * 100}%)` : 'height:0';
  const graf = d.length <= 12 ? `<section class="graf"><div class="leg"><span class="marca-e">Entrou</span><span class="marca-s">Saiu</span></div><div class="cols" style="grid-template-columns:repeat(${d.length},1fr)">${d.map(m => `<button data-a="rmes" data-v="${m.m}" aria-label="${mesAno(m.m)}: entrou ${rs(m.e)}, saiu ${rs(m.s)}"><span class="bs"><i style="${alt(m.e)}"></i><i style="${alt(m.s)}"></i></span><span>${nomeMes(m.m).slice(0, d.length > 7 ? 1 : 3).toUpperCase()}</span></button>`).join('')}</div></section>` : '';
  return graf + `<section><h2>Relatório de cada mês</h2><div class="lista">${d.filter(x => x.e || x.s).map(x => `<button class="item" data-a="rmes" data-v="${x.m}"><span class="txt"><b>${mesAno(x.m)}</b><span class="sub">entrou ${rs(x.e)}, saiu ${rs(x.s)}</span></span><span class="val n ${x.r < 0 ? 'passou-t' : 'e'}">${rs(x.r)}</span></button>`).join('')}</div></section>`;
}
function corpoEntradas(ini, fim) {
  const { E, e } = resumo(ini, fim);
  return E.length ? barras('De onde veio', porCampo(E, i => i.c).map(([id, v]) => [`${cat('e', id).e} ${cat('e', id).n}`, v]), e) + porDatas(E) : vazioRel('Nenhuma entrada neste período');
}
function corpoGastos(ini, fim) {
  const { G, s } = resumo(ini, fim);
  if (!G.length) return vazioRel('Nenhum gasto neste período');
  return barras('Com o que gastei', porCampo(G, i => i.c).map(([id, v]) => [`${cat('s', id).e} ${cat('s', id).n}`, v, id]), s) + barras('Como paguei', porCampo(G, i => FORMAS[i.f]), s) + barras('Onde comprei', porLoja(G).slice(0, 10), s) + porDatas(G);
}
// Lista separada por dia, do mais novo para o mais antigo.
function porDatas(l) {
  const g = {}; for (const i of l) (g[i.pagoEm] ||= []).push(i);
  return Object.entries(g).sort(([a], [b]) => b.localeCompare(a)).map(([d, x]) => lista(d === hoje() ? 'Hoje' : `${DIAS[diaSem(d)]}, ${dm(d)}`, x)).join('');
}
function corpoContas(ini, fim) {
  const h = hoje(), l = contasEntre(ini, fim), ab = l.filter(i => !i.pagoEm), m0 = mesDe(h);
  const meses = Array.from({ length: 12 }, (_, k) => somaMes(m0, k)); garantir(meses.at(-1));
  return (l.length ? blocoContas('Vencidas', ab.filter(i => i.venc < h), 'ruim') + blocoContas('A pagar', ab.filter(i => i.venc >= h)) + blocoPagas('Já pagas', l.filter(i => i.pagoEm)) : vazioRel('Nenhuma conta neste período'))
    + `<section><h2>Contas a pagar por mês</h2><div class="lista">${meses.map(m => { const c = contasDoMes(m), f = soma(c.filter(i => !i.pagoEm)); return `<button class="item baixo" data-a="rmes" data-v="${m}"><span class="txt"><b>${mesAno(m)}</b>${f < soma(c) ? `<span class="sub">total ${rs(soma(c))}</span>` : ''}</span><span class="val n">${f ? rs(f) : soma(c) ? 'tudo pago' : rs(0)}</span></button>`; }).join('')}</div></section>`;
}
function abrirRelDia(d) {
  const x = resumo(d, d);
  abrir(`<div class="corpo">${cab('Relatório do dia')}<div class="quadro"><p>${porExtenso(d)}</p><div class="valor n">${rs(x.r)}</div><p>Lucro do dia</p>${entrouSaiu(x)}</div>${corpoResumo(d, d).replace('Escolha outros dias no calendário.', 'Quando você lançar no Caixa, aparece aqui.')}${botoesPdf(d, d)}</div>`);
}

/* ---------- calendário ---------- */
let C = null; // { m, a, b }
function abrirCalendario() {
  const [ini, fim] = periodo();
  C = { m: mesDe(R.modo === 'per' && !R.ini ? hoje() : ini), a: R.modo === 'per' && R.ini ? ini : null, b: R.modo === 'per' && R.ini ? fim : null };
  desenharCal();
}
function desenharCal() {
  const { m, a, b } = C, h = hoje(), per = R.modo === 'per', meses = R.modo === 'mes' || R.modo === 'ano', [ini, fim] = per ? [a, b || a] : periodo();
  const topo = (t, n) => `<div class="calnav"><button type="button" data-a="calm" data-v="${-n}" aria-label="Voltar">${I.esq}</button><b>${t}</b><button type="button" data-a="calm" data-v="${n}" aria-label="Avançar">${I.dir}</button></div>`;
  let corpo;
  if (meses) corpo = topo(m.slice(0, 4), 12) + `<div class="calmes">${MESES.map((n, k) => { const x = `${m.slice(0, 4)}-${p2(k + 1)}`; return `<button type="button" data-a="cald" data-v="${x}-01" aria-pressed="${R.modo === 'mes' && x === mesDe(R.d)}">${n.slice(0, 3)}</button>`; }).join('')}</div>`;
  else {
    const mov = new Set(); for (const i of S.itens) { if (i.pagoEm) mov.add(i.pagoEm); if (R.tipo === 'contas' && ehConta(i)) mov.add(i.venc); }
    const vao = (diaSem(m + '-01') + 6) % 7;
    corpo = topo(mesAno(m), 1) + `<div class="calgrade">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}${'<i></i>'.repeat(vao)}${Array.from({ length: ultDia(m) }, (_, k) => { const d = `${m}-${p2(k + 1)}`, dentro = ini && d >= ini && d <= fim; return `<button type="button" data-a="cald" data-v="${d}" class="${dentro ? 'dentro' : ''} ${d === ini || d === fim ? 'ponta' : ''} ${d === h ? 'hj' : ''} ${mov.has(d) ? 'mov' : ''}" aria-pressed="${!!dentro}" aria-label="${porExtenso(d)}">${k + 1}</button>`; }).join('')}</div>`;
  }
  abrirManter(`<div class="corpo">${cab(per ? 'Escolher os dias' : meses ? 'Escolher o mês' : R.modo === 'semana' ? 'Escolher a semana' : 'Escolher o dia')}
    ${per ? `<p class="dica">${!a ? 'Toque no primeiro dia.' : !b ? `De ${dma(a)} até... toque no último dia.` : `De ${dma(a)} até ${dma(b)}.`}</p>` : ''}${corpo}
    ${per ? `<div class="pilulas">${[[6, 'Últimos 7 dias'], [14, 'Últimos 15 dias'], [29, 'Últimos 30 dias']].map(([n, t]) => `<button type="button" class="pilula" data-a="ultimos" data-v="${n}">${t}</button>`).join('')}</div><button type="button" class="pri" data-a="calver" ${a ? '' : 'disabled'}>Ver relatório</button>`
      : `<button type="button" class="sec" data-a="cald" data-v="${h}">${meses ? 'Este mês' : R.modo === 'semana' ? 'Esta semana' : 'Hoje'}</button>`}</div>`);
}
const verPeriodo = (a, b) => { R.ini = a; R.fim = b; fechar(); desenhar(); scrollTo(0, 0); };
const irRel = (tipo, modo, d) => { fechar(); R.tipo = tipo; R.modo = modo; R.d = d; acoes.aba('rel'); };
function andar(n) {
  const d = R.d ||= hoje();
  R.d = R.modo === 'dia' ? somaDia(d, n) : R.modo === 'semana' ? somaDia(d, 7 * n) : noDia(somaMes(mesDe(d), R.modo === 'ano' ? 12 * n : n), +d.slice(8));
  if (+R.d.slice(0, 4) < 2020 || +R.d.slice(0, 4) > +hoje().slice(0, 4) + 5) R.d = d;
  desenhar();
}
const acoesRel = {
  rtipo: v => { R.tipo = v; if (v === 'contas' && (R.modo === 'dia' || R.modo === 'semana')) { R.modo = 'mes'; } desenhar(); },
  rmodo: v => { if (v === 'per') { R.modo = 'per'; if (!R.ini) { const h = hoje(); R.ini = R.fim = h; desenhar(); R.ini = R.fim = null; } else desenhar(); return abrirCalendario(); } R.modo = v; R.d ||= hoje(); desenhar(); },
  rant: () => andar(-1), rprox: () => andar(1), calendario: abrirCalendario, reldia: abrirRelDia,
  rmes: v => { R.modo = 'mes'; R.d = v === mesDe(hoje()) ? hoje() : v + '-01'; desenhar(); scrollTo(0, 0); },
  calm: v => { C.m = somaMes(C.m, +v); desenharCal(); },
  cald: v => {
    if (R.modo !== 'per') { R.d = v; fechar(); desenhar(); return; }
    if (!C.a || C.b) { C.a = v; C.b = null; } else [C.a, C.b] = v < C.a ? [v, C.a] : [C.a, v];
    desenharCal();
  },
  ultimos: v => verPeriodo(somaDia(hoje(), -v), hoje()), calver: () => verPeriodo(C.a, C.b || C.a),
  verdia: () => irRel('resumo', 'dia', hoje()),
  pdf: v => { const [a, b] = v.split('|'); fechar(); baixarPdf(a, b); }, enviarpdf: v => enviarPdf(...v.split('|')),
  semana: () => { const s = semanaPronta(); if (s) { baixarPdf(s, somaDia(s, 6)); marcarSemana(s); desenhar(); } }
};

/* ---------- relatório da semana, todo domingo depois do meio-dia ---------- */
const CHAVE_S = 'controle-financeiro-semana';
// Segunda-feira da última semana que já pode ser baixada, se ainda não foi e se teve movimento.
function semanaPronta() {
  const h = hoje(), dom = diaSem(h) === 0, s = dom && new Date().getHours() >= 12 ? segunda(h) : somaDia(segunda(h), -7), x = resumo(s, somaDia(s, 6));
  return S.iniciado && localStorage.getItem(CHAVE_S) !== s && (x.E.length || x.G.length || x.K.length) ? s : null;
}
const marcarSemana = s => { try { localStorage.setItem(CHAVE_S, s); } catch (e) {} };
const avisoSemana = () => { const s = semanaPronta(); return s ? `<button class="alerta bom" data-a="semana"><span>Baixar o relatório da semana, ${dm(s)} a ${dm(somaDia(s, 6))}</span>${I.baixar}</button>` : ''; };
const iphone = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// O iPhone só baixa com um toque; nele fica o botão na tela.
function baixarSemana() { const s = semanaPronta(); if (!s || iphone() || document.hidden || folha.open) return; baixarPdf(s, somaDia(s, 6), 'Relatório da semana baixado'); marcarSemana(s); desenhar(); }

/* ---------- PDF ---------- */
const LARG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const paraPdf = s => String(s).normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\u00A0|\u202F/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\x7E\xA1-\xFF]/g, '').trim();
const largura = (s, t) => [...s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reduce((a, c) => a + (LARG[c.charCodeAt(0) - 32] ?? 556), 0) * t / 1000;
function criarPdf(ini, fim) {
  const x = resumo(ini, fim), pags = []; let p, y;
  const cor = c => c.join(' '), VERDE = [.055, .29, .282], TINTA = [.07, .13, .12], CINZA = [.34, .4, .39], ENTRA = [.03, .46, .39], SAI = [.72, .25, .1];
  const txt = (s, X, Y, t = 10, b = false, c = TINTA, dir = false) => { s = paraPdf(s); p.push(`BT /F${b ? 2 : 1} ${t} Tf ${cor(c)} rg ${(dir ? X - largura(s, t) : X).toFixed(2)} ${Y.toFixed(2)} Td (${s.replace(/[\\()]/g, '\\$&')}) Tj ET`); };
  const cabe = (s, t, w) => { s = paraPdf(s); if (largura(s, t) <= w) return s; while (s && largura(s + '...', t) > w) s = s.slice(0, -1); return s + '...'; };
  const ret = (X, Y, w, h, c) => p.push(`${cor(c)} rg ${X} ${Y.toFixed(2)} ${w} ${h} re f`);
  const nova = () => { p = []; pags.push(p); y = 800; };
  const espaco = n => { if (y - n < 50) nova(); };
  const secao = (n, v) => { espaco(60); y -= 26; txt(n, 40, y, 12, true, VERDE); if (v != null) txt(rs(v), 555, y, 12, true, VERDE, true); y -= 7; ret(40, y, 515, 1, VERDE); };
  const linha = (a, b, c, v, cv) => { espaco(18); y -= 16; txt(a, 40, y, 9.5, false, CINZA); txt(cabe(b, 10, c ? 235 : 390), 108, y); if (c) txt(cabe(c, 9, 120), 352, y, 9, false, CINZA); txt(v, 555, y, 10, true, cv, true); y -= 5; ret(40, y, 515, .4, [.86, .89, .88]); };
  nova();
  ret(0, 752, 595, 90, VERDE); txt('Controle Financeiro', 40, 806, 18, true, [1, 1, 1]);
  const tit = ini === fim ? 'Relatório do dia' : difDias(ini, fim) === 6 ? 'Relatório da semana' : 'Relatório';
  txt(`${tit}: ${nomePeriodo(ini, fim).replace('Hoje, ', '')}`, 40, 784, 11, false, [1, 1, 1]);
  const ag = new Date(); txt(`Feito em ${dma(hoje())} às ${p2(ag.getHours())}:${p2(ag.getMinutes())}`, 40, 766, 9, false, [.8, .9, .88]);
  [['Entrou', x.e, ENTRA], ['Saiu', x.s, SAI], ['Lucro', x.r, x.r < 0 ? SAI : VERDE]].forEach(([n, v, c], k) => { const X = 40 + k * 175; ret(X, 688, 165, 48, [.95, .965, .96]); txt(n, X + 12, 718, 9, false, CINZA); txt(rs(v), X + 12, 699, 15, true, c); });
  y = 688;
  if (x.g) { y -= 20; txt(`${x.g > 0 ? 'Guardei' : 'Tirei do guardado'} ${rs(Math.abs(x.g))} neste período.`, 40, y, 10, false, CINZA); }
  const itens = (n, l, c, dia = i => i.pagoEm) => { if (!l.length) return; secao(n, soma(l)); for (const i of l) linha(dma(dia(i)), titulo(i) + (i.pn ? ` (${i.pi} de ${i.pn})` : ''), `${cat(i.t, i.c).n}, ${FORMAS[i.f]}`, rs(i.v), c); };
  if (!x.E.length && !x.G.length) { y -= 30; txt('Nada entrou nem saiu neste período.', 40, y, 11, false, CINZA); }
  if (ini !== fim && difDias(ini, fim) <= 62) { const l = porDia(ini, fim).reverse(); if (l.length) { secao('Dia a dia'); for (const [d, z] of l) linha(dma(d), `${DIAS[diaSem(d)]}: entrou ${rs(z.e)}, saiu ${rs(z.s)}`, '', rs(z.e - z.s), z.e < z.s ? SAI : ENTRA); } }
  else if (ini !== fim) { secao('Mês a mês'); for (const m of mesesEntre(ini, fim)) if (m.e || m.s) linha(`${m.m.slice(5)}/${m.m.slice(0, 4)}`, `entrou ${rs(m.e)}, saiu ${rs(m.s)}`, '', rs(m.r), m.r < 0 ? SAI : ENTRA); }
  itens('Entradas', x.E, ENTRA); itens('Despesas', x.D, SAI); itens('Contas pagas', x.C, SAI); itens('Compras no cartão (entram na fatura)', x.K, TINTA, i => i.data);
  if (x.G.length) { secao('Gastos por categoria', x.s); for (const [id, v] of porCampo(x.G, i => i.c)) linha(`${Math.round(v / x.s * 100)}%`, cat('s', id).n, '', rs(v), TINTA); }
  itens('Contas que faltam pagar neste período', contasEntre(ini, fim).filter(i => !i.pagoEm), SAI, i => i.venc);
  pags.forEach((q, k) => { p = q; txt(`Página ${k + 1} de ${pags.length}`, 555, 28, 8, false, CINZA, true); });
  // Monta o arquivo: cada letra ocupa um byte, então a posição é o tamanho do texto.
  let o = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const pos = [], obj = s => { pos.push(o.length); o += `${pos.length} 0 obj\n${s}\nendobj\n`; };
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj(`<< /Type /Pages /Count ${pags.length} /Kids [${pags.map((_, k) => `${5 + k * 2} 0 R`).join(' ')}] >>`);
  for (const f of ['Helvetica', 'Helvetica-Bold']) obj(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  pags.forEach((q, k) => { const c = q.join('\n'); obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + k * 2} 0 R >>`); obj(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`); });
  const xref = o.length;
  o += `xref\n0 ${pos.length + 1}\n0000000000 65535 f \n${pos.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${pos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new File([Uint8Array.from(o, c => c.charCodeAt(0))], `relatorio-${ini}${ini === fim ? '' : '-a-' + fim}.pdf`, { type: 'application/pdf' });
}
function baixarPdf(ini, fim, msg = 'Relatório baixado') {
  const f = criarPdf(ini, fim), a = document.createElement('a');
  a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); avisar(`${msg}. Procure em Downloads.`);
}
async function enviarPdf(ini, fim) {
  const f = criarPdf(ini, fim);
  if (!navigator.canShare?.({ files: [f] })) { fechar(); return baixarPdf(ini, fim); }
  try { await navigator.share({ files: [f], title: 'Relatório ' + nomePeriodo(ini, fim) }); } catch (e) { if (e.name !== 'AbortError') { fechar(); baixarPdf(ini, fim); } }
}
