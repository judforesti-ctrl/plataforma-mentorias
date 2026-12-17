// Rotas de visita (pedido da Juliana, 16/12/2026: "vamos descer no aeroporto de tal cidade, quais são todas as cooperativas
// num raio, e uma possível rota de visitas de 1, 2 ou 3 dias"). Regras puras, sem tela (testáveis no Node): distância,
// tempo de carro, onde pousar, e a montagem da rota dia a dia (quem visitar, em que ordem, horário de cada visita,
// almoço e onde dormir). A tela fica em telas/rotas.js.

const RAIO_TERRA = 6371;
const rad = (g) => (g * Math.PI) / 180;
// distância em linha reta (km)
export function distKm(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA * Math.asin(Math.min(1, Math.sqrt(h)));
}
// estrada costuma ser 30% mais comprida que a linha reta; velocidade média cai em trecho curto
export const FATOR_ESTRADA = 1.3;
export function estimar(a, b, fator = 1) {
  const reta = distKm(a, b);
  if (reta < 2) return { km: Math.max(1, Math.round(reta * 1.4)), min: 12, estimado: true };   // mesma cidade
  const km = reta * FATOR_ESTRADA;
  const vel = km < 30 ? 45 : km < 100 ? 65 : 75;
  return { km: Math.round(km), min: Math.round((10 + (km / vel) * 60) * fator), estimado: true };
}
export const chave = (p) => `${Number(p.lat).toFixed(4)},${Number(p.lng).toFixed(4)}`;

// Tempo de carro entre dois pontos: pela tabela de distâncias das ruas (OSRM, quando veio) ou pela estimativa.
// matriz = { pontos: [chave...], seg: [[...]], metros: [[...]] }; fator = ajuste da estimativa pela tabela.
export function fazerViagem(matriz = null, fator = 1) {
  const idx = new Map((matriz && matriz.pontos || []).map((k, i) => [k, i]));
  const cache = new Map();
  return (a, b) => {
    const ka = chave(a), kb = chave(b), k = `${ka}|${kb}`;
    if (cache.has(k)) return cache.get(k);
    let r;
    const i = idx.get(ka), j = idx.get(kb);
    if (ka === kb) r = { km: 1, min: 12 };
    else if (i != null && j != null && matriz.seg[i] && matriz.seg[i][j] != null) {
      // tempo das ruas + 10% (trânsito, cidade) + 5 min (estacionar, achar a sede)
      r = { km: Math.round((matriz.metros[i][j] || 0) / 1000) || estimar(a, b).km, min: Math.max(12, Math.round((matriz.seg[i][j] / 60) * 1.1 + 5)) };
    } else r = estimar(a, b, fator);
    cache.set(k, r);
    return r;
  };
}
// quanto a estimativa erra comparada à tabela das ruas (mediana; fica entre 0,7 e 1,5)
export function calibrar(matriz, pontos) {
  if (!matriz) return 1;
  const r = [];
  const porChave = new Map(pontos.map((p) => [chave(p), p]));
  for (let i = 0; i < matriz.pontos.length; i++) for (let j = 0; j < matriz.pontos.length; j++) {
    const a = porChave.get(matriz.pontos[i]), b = porChave.get(matriz.pontos[j]);
    if (!a || !b || i === j || matriz.seg[i][j] == null) continue;
    const e = estimar(a, b);
    if (e.km < 25) continue;
    r.push(((matriz.seg[i][j] / 60) * 1.1 + 5) / e.min);
  }
  if (r.length < 3) return 1;
  r.sort((x, y) => x - y);
  return Math.min(1.5, Math.max(0.7, r[Math.floor(r.length / 2)]));
}

// horas: '08:30' <-> 510 minutos
export const paraMin = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const hhmm = (min) => { const m = Math.round(min) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const duracao = (min) => { const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`; };

export const OPCOES_PADRAO = {
  raio: 150, dias: 2, saida: '09:30', inicioDia: '08:30', fimDia: '18:00', voltaAte: '17:00', limiteEstrada: '20:00',
  visita: 90, maxDia: 4, almoco: 60, dormir: 'parar', prioridade: 'perto',
};
// 'perto' (padrão, pedido da Juliana: "sugira as visitas por proximidade"): o que dá mais visitas com menos estrada
export const PRIORIDADES = { perto: ['As mais perto umas das outras', 0.1], equilibrio: ['Perto, mas com peso para a nota', 0.35], nota: ['As de maior nota, mesmo mais longe', 1] };
const ALMOCO_DE = 11 * 60 + 30, ALMOCO_ATE = 14 * 60;

function opcoesEmMinutos(o) {
  const op = { ...OPCOES_PADRAO, ...o };
  return {
    dias: Math.max(1, Math.min(7, Number(op.dias) || 1)), saida: paraMin(op.saida), inicioDia: paraMin(op.inicioDia), fimDia: paraMin(op.fimDia),
    voltaAte: paraMin(op.voltaAte), limiteEstrada: Math.max(paraMin(op.limiteEstrada), paraMin(op.fimDia)), visita: Math.max(15, Number(op.visita) || 90),
    maxDia: Math.max(1, Number(op.maxDia) || 4), almoco: Math.max(0, Number(op.almoco) || 0), dormir: op.dormir === 'base' ? 'base' : 'parar',
  };
}

// Percorre a sequência de visitas e devolve o horário de cada coisa, dia a dia. null = não cabe nos dias e horários.
// ctx = { partida, termino (null = não precisa voltar), base (onde dorme no modo 'base'), op (em minutos), viagem }
export function simular(seq, ctx, detalhe = false) {
  const o = ctx.op, V = ctx.viagem;
  let d = 0, t = o.saida, pos = ctx.partida, cont = 0, almocou = !o.almoco, carro = 0;
  const dias = detalhe ? [{ de: pos, inicio: t, itens: [] }] : null;
  const add = (it) => { if (detalhe) dias[d].itens.push(it); };
  const almoca = (onde, hora, naEstrada = false) => { add({ tipo: 'almoco', onde, hora, min: o.almoco, naEstrada }); almocou = true; };
  const viaja = (para) => {           // devolve a hora de chegada (com almoço, se cair na hora) sem gravar nada
    let tt = t, almoco = null;
    if (!almocou && tt >= ALMOCO_DE && tt <= ALMOCO_ATE) { almoco = { onde: pos, hora: tt }; tt += o.almoco; }
    const v = V(pos, para);
    let chega = tt + v.min;
    if (!almocou && !almoco && tt < ALMOCO_DE && chega > ALMOCO_ATE) { almoco = { onde: null, hora: tt + Math.max(0, ALMOCO_DE + 30 - tt), naEstrada: true }; chega += o.almoco; }
    else if (!almocou && !almoco && chega >= ALMOCO_DE + 20 && chega <= ALMOCO_ATE) { almoco = { onde: para, hora: chega }; chega += o.almoco; }
    return { v, sai: almoco && almoco.onde === pos ? tt : t, chega, almoco };
  };
  const grava = (para, r) => {
    if (r.almoco && r.almoco.onde === pos) almoca(pos, r.almoco.hora);
    if (r.almoco && r.almoco.naEstrada) almoca(null, r.almoco.hora, true);
    carro += r.v.min;
    add({ tipo: 'viagem', de: pos, para, km: r.v.km, min: r.v.min, saida: r.sai, chegada: r.chega - (r.almoco && r.almoco.onde === para ? o.almoco : 0) });
    if (r.almoco && r.almoco.onde === para) almoca(para, r.almoco.hora);
  };
  const dormir = () => {
    if (o.dormir === 'base' && chave(pos) !== chave(ctx.base)) {
      const r = viaja(ctx.base);
      if (r.chega > o.limiteEstrada) return false;
      grava(ctx.base, r); t = r.chega; pos = ctx.base;
    }
    if (detalhe) { dias[d].fim = t; dias[d].pernoite = pos; }
    d++;
    if (d >= o.dias) return false;
    t = o.inicioDia; cont = 0; almocou = !o.almoco;
    if (detalhe) dias.push({ de: pos, inicio: t, itens: [] });
    return true;
  };
  const visita = (s) => {
    if (cont >= o.maxDia) return false;
    const r = viaja(s);
    // visita começa no quarto de hora seguinte (é assim que se marca: 9h45, 10h) e isso dá uma folga na chegada
    const ini = Math.ceil(Math.max(r.chega, o.inicioDia) / 15) * 15, fim = ini + o.visita;
    if (fim > o.fimDia) return false;
    // no modo 'base', quem dorme na base precisa conseguir voltar depois desta visita
    if (o.dormir === 'base' && chave(s) !== chave(ctx.base) && fim + V(s, ctx.base).min > o.limiteEstrada) return false;
    grava(s, r);
    add({ tipo: 'visita', parada: s, chegada: ini, saida: fim });
    t = fim; pos = s; cont++;
    return true;
  };
  for (const s of seq) {
    if (visita(s)) continue;
    if (!dormir() || !visita(s)) return null;
  }
  if (ctx.termino) {
    const volta = () => { const r = viaja(ctx.termino); if (r.chega > o.voltaAte) return false; grava(ctx.termino, r); t = r.chega; pos = ctx.termino; return true; };
    if (!volta()) {
      if (o.dormir === 'base' && chave(ctx.base) === chave(ctx.termino)) return null;   // já estaria na base
      if (!dormir() || !volta()) return null;
    }
  }
  const fimAbs = d * 1440 + t;
  // custo = minutos de carro (o que se quer economizar) + um pouco do horário em que a viagem acaba (desempate)
  const custo = carro + fimAbs * 0.02;
  if (!detalhe) return { fimAbs, carro, custo };
  dias[d].fim = t; dias[d].pernoite = null; dias[d].chegou = !!ctx.termino;
  for (const dia of dias) {
    dia.km = dia.itens.filter((i) => i.tipo === 'viagem').reduce((s, i) => s + i.km, 0);
    dia.minCarro = dia.itens.filter((i) => i.tipo === 'viagem').reduce((s, i) => s + i.min, 0);
    dia.visitas = dia.itens.filter((i) => i.tipo === 'visita').length;
  }
  return { fimAbs, carro, custo, dias };
}

// Monta a rota. candidatos: [{ id, lat, lng, nota, ... }] (já filtrados pelo raio); fixas: ids que precisam entrar;
// tirar: ids que não entram. Devolve { dias, visitas, km, minCarro, foraDoPlano, naoCouberam, erro }.
export function planejar({ partida, termino = null, base = null, candidatos, opcoes = {}, viagem = null, fixas = [], tirar = [] }) {
  const op = opcoesEmMinutos(opcoes);
  if (op.saida == null || op.inicioDia == null || op.fimDia == null || op.voltaAte == null) return { erro: 'Confira os horários.' };
  const ctx = { partida, termino, base: base || partida, op, viagem: viagem || fazerViagem() };
  const vazio = simular([], ctx);
  if (!vazio) return { erro: termino ? 'Com esses horários não dá nem para voltar ao ponto de chegada. Confira a hora de saída e a hora de voltar.' : 'Confira os horários.' };
  const peso = (PRIORIDADES[opcoes.prioridade] || PRIORIDADES.perto)[1];
  const valor = (c) => 1 + peso * (Number(c.nota) || 0);
  const fora = new Set(tirar);
  const lista = candidatos.filter((c) => !fora.has(c.id));
  const fixasL = lista.filter((c) => fixas.includes(c.id)).sort((a, b) => distKm(partida, a) - distKm(partida, b));
  let seq = [], atual = vazio;
  const melhorPosicao = (c, s, porTempo) => {
    let melhor = null;
    for (let i = 0; i <= s.length; i++) {
      const s2 = [...s.slice(0, i), c, ...s.slice(i)];
      const r = simular(s2, ctx);
      if (!r) continue;
      const delta = Math.max(1, r.custo - atual.custo);
      const nota = porTempo ? -delta : valor(c) / (delta + op.visita);
      if (!melhor || nota > melhor.nota) melhor = { seq: s2, r, nota };
    }
    return melhor;
  };
  const naoCouberam = [];
  for (const f of fixasL) {
    const m = melhorPosicao(f, seq, true);
    if (m) { seq = m.seq; atual = m.r; } else naoCouberam.push(f);
  }
  const usados = new Set(seq.map((c) => c.id));
  const inserir = () => {
    let mudou = false;
    for (;;) {
      let melhor = null;
      for (const c of lista) {
        if (usados.has(c.id) || naoCouberam.includes(c)) continue;
        const m = melhorPosicao(c, seq, false);
        if (m && (!melhor || m.nota > melhor.nota)) melhor = { ...m, c };
      }
      if (!melhor) return mudou;
      seq = melhor.seq; atual = melhor.r; usados.add(melhor.c.id); mudou = true;
    }
  };
  // encurtar: inverter trechos (2-opt) e mudar uma visita de lugar, enquanto terminar mais cedo
  const melhorar = () => {
    for (let volta = 0; volta < 30; volta++) {
      let achou = false;
      for (let i = 0; i < seq.length - 1 && !achou; i++) for (let j = i + 1; j < seq.length && !achou; j++) {
        const s2 = [...seq.slice(0, i), ...seq.slice(i, j + 1).reverse(), ...seq.slice(j + 1)];
        const r = simular(s2, ctx);
        if (r && r.custo < atual.custo - 0.5) { seq = s2; atual = r; achou = true; }
      }
      for (let i = 0; i < seq.length && !achou; i++) for (let j = 0; j < seq.length && !achou; j++) {
        if (i === j) continue;
        const s1 = [...seq.slice(0, i), ...seq.slice(i + 1)];
        const s2 = [...s1.slice(0, j), seq[i], ...s1.slice(j)];
        const r = simular(s2, ctx);
        if (r && r.custo < atual.custo - 0.5) { seq = s2; atual = r; achou = true; }
      }
      if (!achou) return;
    }
  };
  for (let rodada = 0; rodada < 3; rodada++) { inserir(); melhorar(); if (!inserir()) break; }
  const det = simular(seq, ctx, true);
  const foraDoPlano = lista.filter((c) => !usados.has(c.id) && !naoCouberam.includes(c))
    .sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0) || distKm(partida, a) - distKm(partida, b));
  return {
    dias: det.dias, visitas: seq.length, ordem: seq.map((c) => c.id),
    km: det.dias.reduce((s, d) => s + d.km, 0), minCarro: det.dias.reduce((s, d) => s + d.minCarro, 0),
    foraDoPlano, naoCouberam, op,
  };
}

// Onde vale a pena pousar: aeroportos com mais candidatos no raio (linha reta)
export function rankingAeroportos(aeroportos, candidatos, raio) {
  return aeroportos.map(([iata, nome, uf, lat, lng]) => {
    const p = { lat, lng };
    const perto = candidatos.filter((c) => distKm(p, c) <= raio);
    if (!perto.length) return null;
    const cidades = new Set(perto.map((c) => `${c.cidade}|${c.uf}`));
    return { iata, nome, uf, lat, lng, qtd: perto.length, cidades: cidades.size, soma: perto.reduce((s, c) => s + 1 + (Number(c.nota) || 0), 0),
      ufs: [...new Set(perto.map((c) => c.uf))], maisPerto: Math.min(...perto.map((c) => distKm(p, c))) };
  }).filter(Boolean).sort((a, b) => b.soma - a.soma || b.qtd - a.qtd);
}

// Cidade pelo nome (sem acento, sem maiúscula) e UF
export const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
export function indiceMunicipios(municipios) {
  const porNome = new Map(), porIbge = new Map();
  for (const [ibge, nome, uf, lat, lng] of municipios) {
    const m = { ibge, nome, uf, lat, lng };
    porNome.set(`${normal(nome)}|${uf}`, m); porIbge.set(String(ibge), m);
  }
  return { porNome, porIbge, achar: (cidade, uf) => porNome.get(`${normal(cidade)}|${String(uf || '').toUpperCase()}`) || null };
}

// Endereço para o GPS (o da Receita, que a plataforma completou), ou o nome e a cidade
export function enderecoDe(e) {
  const end = [e.endereco, e.cidade && `${e.cidade} - ${e.uf || ''}`, e.cep].filter(Boolean).join(', ');
  return end || `${e.nome}, ${e.cidade || ''} ${e.uf || ''}`.trim();
}
export const linkGoogle = (destino) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}&travelmode=driving`;
export const linkWaze = (destino, p) => (destino ? `https://waze.com/ul?q=${encodeURIComponent(destino)}&navigate=yes` : `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`);
// o dia inteiro no Google Maps: saída, cada visita e onde termina (até 10 pontos)
export function linkGoogleDia(pontos) {
  const ps = pontos.slice(0, 10).map((p) => encodeURIComponent(typeof p === 'string' ? p : `${p.lat},${p.lng}`));
  return `https://www.google.com/maps/dir/${ps.join('/')}`;
}

// Datas da viagem (dia de ida + n) e o que cai em fim de semana ou feriado
export function datasDaViagem(ida, dias, feriadoDe = () => null) {
  if (!ida) return [];
  const out = [];
  for (let n = 0; n < dias; n++) {
    const dt = new Date(`${ida}T12:00:00Z`); dt.setUTCDate(dt.getUTCDate() + n);
    const dia = dt.toISOString().slice(0, 10), sem = dt.getUTCDay();
    out.push({ dia, sem, aviso: sem === 0 ? 'domingo' : sem === 6 ? 'sábado' : feriadoDe(dia) || null });
  }
  return out;
}

// Mensagem pronta para marcar a visita
// hora arredondada para o quarto de hora, do jeito que se fala: 9h45, 10h
export function horaFalada(h) {
  const m = paraMin(h); if (m == null) return '';
  const r = Math.round(m / 15) * 15;
  return `${Math.floor(r / 60)}h${r % 60 ? String(r % 60).padStart(2, '0') : ''}`;
}
export function mensagemVisita({ quem, empresa, cidade, dia, hora }) {
  const quando = dia ? `no dia ${dia.slice(8, 10)}/${dia.slice(5, 7)}` : 'nos próximos dias';
  hora = dia && hora ? horaFalada(hora) : '';   // sem o dia da viagem, a hora não faz sentido
  return `Olá! Tudo bem? Aqui é a ${quem}, da Mentorei. Trabalhamos com o desenvolvimento de lideranças e equipes de cooperativas, como parceira do Sescoop. `
    + `Vou estar em ${cidade} ${quando} e gostaria de passar aí para conhecer a ${empresa} e tomar um café rápido, de uns 30 minutos, com quem cuida do desenvolvimento das pessoas. `
    + `${hora ? `Seria possível às ${hora}? ` : ''}Se outro horário for melhor, é só me dizer.`;
}

// ---------- quem entra na rota ----------
export const QUEM = { nunca: 'Nunca compraram', ex_cliente: 'Clientes inativos', ativa: 'Clientes ativos' };
export const FILTROS_PADRAO = { quem: ['nunca', 'ex_cliente'], soCoop: true, sistemas: [] };
const PORTE_NOTA = { 'Grande (Plena)': 2, Grande: 2, Central: 1 };   // Grande = bases do Agro e das franqueadoras
const ORDEM_ETAPA = ['prospectar', 'novo', 'contato', 'reuniao', 'apresentacao', 'proposta', 'negociacao'];
const naoEComprador = (nome) => /^cliente sem nome/i.test(String(nome || ''));

// Empresas que podem entrar numa rota, com o ponto no mapa e a nota (a mesma do Meu dia: estado com clientes +2,
// porte Grande +2 / Central +1, e-mail +0,5, telefone +0,5; e aqui também: já comprou +2, conversa em andamento +1).
// situacao: empresa_id -> nunca|ex_cliente|ativa; locais: empresa_id -> { lat, lng, precisao, situacao_receita };
// mun: indiceMunicipios(). Devolve { candidatos, semLocal, foraReceita }.
export function candidatosDe({ empresas, oportunidades, situacao, locais, mun, filtros = FILTROS_PADRAO }) {
  const f = { ...FILTROS_PADRAO, ...filtros };
  const sit = (e) => situacao.get(e.id) || 'nunca';
  const ufsClientes = new Set(empresas.filter((e) => e.uf && sit(e) !== 'nunca').map((e) => e.uf));
  const opsDe = new Map();
  for (const o of oportunidades) { if (!opsDe.has(o.empresa_id)) opsDe.set(o.empresa_id, []); opsDe.get(o.empresa_id).push(o); }
  const candidatos = [], semLocal = [], foraReceita = [];
  for (const e of empresas) {
    if (naoEComprador(e.nome)) continue;
    // "Só cooperativas" não esconde quem é de um sistema escolhido de propósito (ex.: Franquias, que são empresas)
    if (f.soCoop && e.tipo !== 'cooperativa' && !(f.sistemas.length && f.sistemas.includes(e.sistema))) continue;
    const s = sit(e);
    if (!f.quem.includes(s)) continue;
    if (f.sistemas.length && !f.sistemas.includes(e.sistema || 'Sem sistema')) continue;
    const ops = opsDe.get(e.id) || [];
    const abertas = ops.filter((o) => o.etapa !== 'fechado' && o.etapa !== 'perdido');
    if (ops.some((o) => o.lista === 'Cadastro repetido') && !abertas.some((o) => o.lista !== 'Cadastro repetido')) continue;
    if (!abertas.length && ops.some((o) => o.etapa === 'perdido' && o.motivo_perda === 'sem_perfil')) continue;   // tirada da lista
    const l = locais.get(e.id);
    if (l && l.situacao_receita && !/^ATIVA/i.test(l.situacao_receita)) { foraReceita.push({ ...e, situacao_receita: l.situacao_receita }); continue; }
    const m = e.cidade ? mun.achar(e.cidade, e.uf) : null;      // o nome da cidade com acento, como o IBGE escreve
    let ponto = l && l.lat != null ? { lat: l.lat, lng: l.lng, precisao: l.precisao || 'cep' } : null;
    if (!ponto && m) ponto = { lat: m.lat, lng: m.lng, precisao: 'cidade' };
    if (!ponto) { semLocal.push(e); continue; }
    const op = abertas.sort((a, b) => ORDEM_ETAPA.indexOf(b.etapa) - ORDEM_ETAPA.indexOf(a.etapa))[0] || null;
    const nota = (ufsClientes.has(e.uf) ? 2 : 0) + (PORTE_NOTA[e.porte] || 0) + (e.email ? 0.5 : 0) + (e.telefone ? 0.5 : 0)
      + (s === 'ex_cliente' ? 2 : 0) + (op && op.etapa !== 'prospectar' ? 1 : 0);
    candidatos.push({ id: e.id, nome: e.nome, razao: e.razao_social, cidade: m ? m.nome : e.cidade, uf: e.uf, sistema: e.sistema, central: e.central, porte: e.porte,
      telefone: e.telefone, email: e.email, endereco: e.endereco, cep: e.cep, situacao: s, op, etapa: op ? op.etapa : null, nota, ...ponto });
  }
  return { candidatos, semLocal, foraReceita };
}
export const dentroDoRaio = (candidatos, ponto, raio) => candidatos.filter((c) => distKm(ponto, c) <= raio);

// O que vai para o banco: o plano sem as fichas inteiras (só id, nome, cidade e o ponto)
const enxuto = (p) => (p ? { id: p.id || null, nome: p.nome, cidade: p.cidade || null, uf: p.uf || null, lat: p.lat, lng: p.lng, tipo: p.tipo || (p.id ? 'empresa' : 'lugar') } : null);
export function planoParaGuardar(plano) {
  return {
    visitas: plano.visitas, km: plano.km, minCarro: plano.minCarro, ordem: plano.ordem,
    dias: plano.dias.map((d) => ({ de: enxuto(d.de), inicio: d.inicio, fim: d.fim, pernoite: enxuto(d.pernoite), chegou: !!d.chegou, km: d.km, minCarro: d.minCarro, visitas: d.visitas,
      itens: d.itens.map((i) => (i.tipo === 'viagem' ? { tipo: 'viagem', de: enxuto(i.de), para: enxuto(i.para), km: i.km, min: i.min, saida: i.saida, chegada: i.chegada }
        : i.tipo === 'visita' ? { tipo: 'visita', parada: enxuto(i.parada), chegada: i.chegada, saida: i.saida }
          : { tipo: 'almoco', onde: enxuto(i.onde), hora: i.hora, min: i.min, naEstrada: !!i.naEstrada })) })),
    foraDoPlano: (plano.foraDoPlano || []).slice(0, 60).map((c) => c.id), naoCouberam: (plano.naoCouberam || []).map((c) => c.id),
  };
}

// ---------- procurar por cooperativa, cidade ou estado ----------
export const ESTADOS = { AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará', PB: 'Paraíba', PE: 'Pernambuco', PI: 'Piauí',
  PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul', SC: 'Santa Catarina',
  SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins' };
const PORTE_AERO = { g: 'aeroporto grande', m: 'aeroporto médio', p: 'aeroporto pequeno' };
export const porteAeroporto = (t) => PORTE_AERO[t] || '';

// Sugestões enquanto digita: empresas (nome, razão social ou cidade), cidades e estados
export function procurar(q, { empresas, municipios }) {
  const t = normal(q);
  if (t.length < 2) return [];
  const nivel = (s) => { const n = normal(s); return n === t ? 0 : n.startsWith(t) ? 1 : n.includes(` ${t}`) ? 2 : n.includes(t) ? 3 : 9; };
  const emp = empresas.map((e) => ({ e, n: Math.min(nivel(e.nome), nivel(e.razao || '') + 1, nivel(e.cidade || '') + 2) })).filter((x) => x.n < 9)
    .sort((a, b) => a.n - b.n || (Number(b.e.nota) || 0) - (Number(a.e.nota) || 0) || a.e.nome.localeCompare(b.e.nome)).slice(0, 6)
    .map(({ e }) => ({ tipo: 'empresa', id: e.id, nome: e.nome, detalhe: `${e.cidade || ''}${e.uf ? `/${e.uf}` : ''}${e.sistema ? ` · ${e.sistema}` : ''}` }));
  // cidade com empresa da lista vem antes (Cascavel/PR antes de Cascavel/CE)
  const comEmpresa = new Map();
  for (const e of empresas) { const k = `${normal(e.cidade)}|${e.uf}`; comEmpresa.set(k, (comEmpresa.get(k) || 0) + 1); }
  const qtd = (m) => comEmpresa.get(`${normal(m[1])}|${m[2]}`) || 0;
  const cid = municipios.map((m) => ({ m, n: nivel(m[1]) })).filter((x) => x.n < 3)
    .sort((a, b) => a.n - b.n || (qtd(b.m) > 0) - (qtd(a.m) > 0) || a.m[1].length - b.m[1].length || a.m[1].localeCompare(b.m[1])).slice(0, 5)
    .map(({ m }) => ({ tipo: 'cidade', ibge: m[0], nome: m[1], uf: m[2], detalhe: `cidade · ${m[2]}${qtd(m) ? ` · ${qtd(m)} na lista` : ''}` }));
  const ufs = Object.entries(ESTADOS).filter(([uf, nome]) => normal(uf) === t || nivel(nome) < 3).slice(0, 3)
    .map(([uf, nome]) => ({ tipo: 'uf', uf, nome, detalhe: `estado · ${uf}` }));
  return [...ufs, ...cid, ...emp];
}
// Aeroportos mais perto de um ponto (linha reta), com o maior mais perto, se ele não estiver entre os primeiros
export function aeroportosPerto(ponto, aeroportos, n = 3) {
  const lista = aeroportos.map(([iata, nome, uf, lat, lng, porte]) => ({ iata, nome, uf, lat, lng, porte: porte || 'p', km: distKm(ponto, { lat, lng }) }))
    .sort((a, b) => a.km - b.km);
  const perto = lista.slice(0, n);
  const grande = lista.find((a) => a.porte === 'g');
  if (grande && !perto.includes(grande)) perto.push({ ...grande, maiorPerto: true });
  return perto;
}
// As empresas em volta de um ponto, da mais perto para a mais longe (até o raio)
export const emVolta = (ponto, lista, raio = Infinity) => lista.map((c) => ({ c, km: distKm(ponto, c) })).filter((x) => x.km <= raio).sort((a, b) => a.km - b.km);
// Centro de um grupo de pontos (para achar o aeroporto mais perto das escolhidas)
export function centro(pontos) {
  if (!pontos.length) return null;
  return { lat: pontos.reduce((s, p) => s + p.lat, 0) / pontos.length, lng: pontos.reduce((s, p) => s + p.lng, 0) / pontos.length };
}
