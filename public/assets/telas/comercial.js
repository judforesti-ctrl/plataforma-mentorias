// Comercial › Painel do consultor (pedido da Juliana, 18/12/2026: "vamos pensar num painel do consultor de venda"; prévia aprovada
// em https://claude.ai/artifact/NQ5VdQWz1asR5Dbza4NoWS). A primeira tela de quem vende: conversas esperando resposta (script 101),
// retornos do pipeline, valor em aberto, meta do mês, a lista do dia (as mesmas regras do Meu dia de Vendas, que continua lá:
// decisão dela), agenda de hoje, funil por etapa, "quentes" e atalhos. Lê os mesmos dados de Vendas (carregar), nada novo no banco.
// CADA PESSOA ARRUMA O SEU (pedido dela no mesmo dia, script 102): botão "Arrumar meu painel" escolhe quais números e blocos
// aparecem, a ordem e a coluna (larga ou estreita). Regras e janela em ../paineis.js; o jeito padrão é o da prévia aprovada.
// Blocos que nascem desligados (cada um liga se quiser): fechado no mês, propostas esperando resposta, quentes (número),
// retornos para fazer (lista com nomes) e fechados no mês (lista).
import { sb, esc, hojeISO, horaBR, dataBR, explicarErro, avisar } from '../base.js';
import { primeiroNome, janela } from './agenda-dados.js';
import { carregar, lerTudo, noFunil, aberta, dinheiro, NOME_ETAPA, SITUACOES, situacaoAuto, formOportunidade } from './vendas.js';
import { montarDia, metasDe, PADRAO_METAS } from './vendas-dia.js';
import { CANAIS, esperaTexto, cortar } from '../conversas-regras.js';
import { vezesDaReuniao } from '../agenda-regras.js';
import { lerArranjo, salvarArranjo, janelaArrumar, visiveis } from '../paineis.js';
import { blocoRepasses, ligarBlocoRepasses } from '../repasses.js';

const TZ = 'America/Sao_Paulo';
const diaDe = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ }) : '');
const ETAPAS_FUNIL = ['novo', 'contato', 'reuniao', 'apresentacao', 'proposta', 'negociacao'];
const CONTATO_HUMANO = new Set(['ligacao', 'email', 'whatsapp', 'mensagem', 'reuniao', 'apresentacao', 'proposta']);
const est = { pessoa: null };

export const CATALOGO_CONSULTOR = {
  listas: [
    { id: 'numeros', nome: 'Números do alto', dica: 'Os cartões com os números do dia, lado a lado.' },
    { id: 'larga', nome: 'Coluna larga (à esquerda)', troca: 'colunas', curto: 'Coluna larga', seta: '←' },
    { id: 'estreita', nome: 'Coluna estreita (à direita)', troca: 'colunas', curto: 'Coluna estreita', seta: '→' },
  ],
  blocos: [
    { id: 'n-conversas', lista: 'numeros', nome: 'Conversas esperando resposta', desc: 'WhatsApp, Instagram e Messenger, com a mais antiga.' },
    { id: 'n-retornos', lista: 'numeros', nome: 'Retornos vencidos ou de hoje', desc: 'Próximos contatos do pipeline que já chegaram.' },
    { id: 'n-aberto', lista: 'numeros', nome: 'Em aberto no funil', desc: 'Valor das oportunidades abertas.' },
    { id: 'n-meta', lista: 'numeros', nome: 'Meta do mês', desc: 'Quanto da meta já foi fechado e a comissão.' },
    { id: 'n-fechado', lista: 'numeros', nome: 'Fechado no mês', desc: 'Valor e quantidade de vendas fechadas no mês.', ver: false },
    { id: 'n-propostas', lista: 'numeros', nome: 'Propostas esperando resposta', desc: 'Oportunidades em proposta enviada ou negociação.', ver: false },
    { id: 'n-quentes', lista: 'numeros', nome: 'Quentes agora', desc: 'Quem mostrou interesse e ninguém falou ainda.', ver: false },
    { id: 'responder', lista: 'larga', nome: 'Responder agora', desc: 'As conversas que estão esperando resposta.' },
    { id: 'dia', lista: 'larga', nome: 'Sua lista do dia', desc: 'Retornos, clientes inativos e prospecção, com a meta do dia.' },
    { id: 'agenda', lista: 'larga', nome: 'Hoje na agenda', desc: 'Reuniões e próximos passos marcados para hoje.' },
    { id: 'retornos', lista: 'larga', nome: 'Retornos para fazer', desc: 'A lista com o nome de cada retorno vencido ou de hoje.', ver: false },
    { id: 'propostas', lista: 'larga', nome: 'Propostas esperando resposta', desc: 'Cada proposta aberta e há quanto tempo ninguém conversa.', ver: false },
    { id: 'funil', lista: 'estreita', nome: 'Funil por etapa', desc: 'Quantas oportunidades e quanto em cada etapa.' },
    { id: 'quentes', lista: 'estreita', nome: 'Quentes agora', desc: 'Contatos novos e quem abriu os e-mails dos funis.' },
    { id: 'atalhos', lista: 'estreita', nome: 'Atalhos', desc: 'Marcar reunião, enviar proposta, prospecção, rotas.' },
    { id: 'fechados', lista: 'estreita', nome: 'Fechados no mês', desc: 'As vendas fechadas no mês, com o valor.', ver: false },
  ],
};

const seloCanal = (tipo) => { const c = CANAIS[tipo] || { nome: tipo, cor: '#1C3139', fundo: '#E3E9EB' }; return `<span class="cm-canal" style="color:${c.cor};background:${c.fundo}">${esc(c.nome)}</span>`; };
const seloSit = (s) => (s && SITUACOES[s] ? `<span class="${SITUACOES[s][1]}">${SITUACOES[s][0]}</span>` : '');
const plural = (n, um, varios) => (n === 1 ? um : varios);
// até 5 números numa linha; mais que isso, duas linhas equilibradas (6 = 3 + 3, 7 = 4 + 3)
export const linhasDeNumeros = (ids) => (ids.length <= 5 ? (ids.length ? [ids] : []) : [ids.slice(0, Math.ceil(ids.length / 2)), ids.slice(Math.ceil(ids.length / 2))]);
const diasDesde = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400e3)) : null);

export async function render(ctx, el) {
  el.innerHTML = '<p class="carregando">Montando o seu painel…</p>';
  const hoje = hojeISO();
  const mes = hoje.slice(0, 7);
  let d;
  try { d = await carregar(); } catch (e) { el.innerHTML = `<div class="aviso erro">${esc(explicarErro(e))}</div>`; return null; }
  if (d.falta) { el.innerHTML = '<div class="aviso erro">Vendas ainda não está ligada no banco (script 19).</div>'; return null; }
  const desde = new Date(Date.now() - 35 * 86400e3).toISOString();
  const [rs, ri, cfg, rc, rm, rmv, rr, arranjoLido] = await Promise.all([
    sb.rpc('situacao_clientes'),
    lerTudo(() => sb.from('interacoes').select('id, oportunidade_id, tipo, texto, quando, por').gte('quando', desde).order('quando')),
    sb.from('configuracoes').select('valor').eq('chave', 'vendas_dia').maybeSingle(),
    sb.from('conversas').select('id, nome, telefone, esperando, nao_lidas, ultima_previa, cliente_em, ultima_em, responsavel_id, empresa_id, canal:canais_mensagem(tipo)').eq('situacao', 'aberta').eq('esperando', true).order('cliente_em', { ascending: true }).limit(300),
    sb.from('vendas_metas_pessoa').select('*').eq('mes', `${mes}-01`),
    sb.from('metas_vendas').select('*'),
    sb.from('agenda_reunioes').select('id, titulo, dia, hora_inicio, hora_fim, participantes, criado_por, meet_link, situacao, recorrencia'),
    lerArranjo(sb, 'consultor', ctx.perfil.id, CATALOGO_CONSULTOR),
  ]);
  let arranjo = arranjoLido;
  const situacao = new Map(((rs.error ? [] : rs.data) || []).map((s) => [s.empresa_id, s.situacao]));
  if (rs.error) for (const e of d.empresas) situacao.set(e.id, situacaoAuto(e.id, d));
  const empresas = new Map(d.empresas.map((e) => [e.id, e]));
  const interacoes = ri.error ? [] : ri.data || [];
  const conversasLigadas = !rc.error;
  const conversas = rc.error ? [] : rc.data || [];
  if (est.pessoa === null) est.pessoa = d.equipe.some((p) => p.id === ctx.perfil.id) ? ctx.perfil.id : '';

  function desenhar() {
    const pessoa = est.pessoa;
    const minha = (id) => !pessoa || id === pessoa;
    const ops = d.oportunidades;
    const nomeEmp = (o) => (o.empresa || empresas.get(o.empresa_id) || {}).nome || '';
    // números
    const esperando = conversas.filter((c) => !pessoa || c.responsavel_id === pessoa || !c.responsavel_id);
    const maisAntiga = esperando[0];
    const metas = metasDe((cfg.data && cfg.data.valor) || { padrao: PADRAO_METAS }, pessoa || 'equipe');
    const dia = montarDia({ oportunidades: ops, empresas, situacao, interacoes, metas, pessoa, hoje });
    const retornos = dia.pipeline.vencidos.length;
    const doFunil = ops.filter((o) => noFunil(o) && minha(o.responsavel_id));
    const emAberto = doFunil.reduce((a, o) => a + Number(o.valor || 0), 0);
    const fechadas = ops.filter((o) => o.etapa === 'fechado' && String(o.fechado_em || '').slice(0, 7) === mes && minha(o.responsavel_id))
      .sort((a, b) => String(b.fechado_em || '').localeCompare(String(a.fechado_em || '')));
    const fechado = fechadas.reduce((a, o) => a + Number(o.valor || 0), 0);
    const metaP = pessoa ? (rm.data || []).find((x) => x.pessoa === pessoa) : null;
    const metaE = !pessoa ? (rmv.data || []).find((x) => String(x.mes).slice(0, 7) === mes) : null;
    const meta = pessoa ? (metaP && Number(metaP.meta)) || 0 : (metaE && Number(metaE.valor)) || 0;
    const comissao = metaP && metaP.comissao_pct ? fechado * Number(metaP.comissao_pct) / 100 : 0;
    const pctMeta = meta ? Math.min(100, Math.round((fechado / meta) * 100)) : 0;
    const nomeMes = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
    const propostas = doFunil.filter((o) => o.etapa === 'proposta' || o.etapa === 'negociacao')
      .sort((a, b) => String(a.ultima_interacao_em || a.criado_em || '').localeCompare(String(b.ultima_interacao_em || b.criado_em || '')));
    const valorPropostas = propostas.reduce((a, o) => a + Number(o.valor || 0), 0);

    // agenda de hoje: reuniões + retornos com hora marcada
    const agenda = [];
    for (const r of rr.error ? [] : rr.data || []) {
      if (r.situacao === 'cancelada' || !vezesDaReuniao(r, hoje, hoje).length) continue;
      if (pessoa && r.criado_por !== pessoa && !(r.participantes || []).includes(pessoa)) continue;
      agenda.push({ hora: String(r.hora_inicio || '').slice(0, 5), titulo: r.titulo, sub: 'Reunião', link: r.meet_link ? `<a class="btn peq" href="${esc(r.meet_link)}" target="_blank" rel="noopener">Entrar no Meet</a>` : '<a class="btn peq" href="#/agenda">Ver na agenda</a>' });
    }
    for (const o of ops) {
      if (!aberta(o) || diaDe(o.proximo_contato_em) !== hoje || !(minha(o.proximo_contato_por || o.responsavel_id) || (pessoa && o.repasse_para === pessoa))) continue;
      agenda.push({ hora: horaBR(o.proximo_contato_em), titulo: `${nomeEmp(o)} · ${o.proximo_contato_obs || o.titulo}`, sub: 'Próximo passo do pipeline', link: `<a class="btn peq" href="#/vendas/oportunidade/${o.id}">Abrir</a>` });
    }
    agenda.sort((a, b) => a.hora.localeCompare(b.hora));

    // quentes: mostraram interesse (contato novo do site/WhatsApp, engajou no funil de e-mail) e ainda ninguém falou com eles
    const falouCom = new Set(interacoes.filter((i) => i.por && CONTATO_HUMANO.has(i.tipo)).map((i) => i.oportunidade_id));
    const limite = new Date(Date.now() - 21 * 86400e3).toISOString();
    const todosQuentes = ops.filter((o) => noFunil(o) && (!o.responsavel_id || minha(o.responsavel_id)) && !falouCom.has(o.id)
      && (o.etapa === 'novo' || (/^Engajou no funil/i.test(o.titulo || '') && String(o.criado_em || '') >= limite)))
      .sort((a, b) => String(b.criado_em || '').localeCompare(String(a.criado_em || '')));
    const quentes = todosQuentes.slice(0, 6);
    const porque = (o) => (o.etapa === 'novo' ? `Contato novo${o.origem ? ` · ${o.origem}` : ''}` : `Abriu os e-mails do funil · ${String(o.titulo || '').replace(/^Engajou no funil\s*·?\s*/i, '')}`);

    // funil
    const porEtapa = ETAPAS_FUNIL.map((k) => { const l = doFunil.filter((o) => o.etapa === k); return { k, n: l.length, valor: l.reduce((a, o) => a + Number(o.valor || 0), 0) }; });
    const maior = Math.max(1, ...porEtapa.map((x) => x.n));

    const linhaDoDia = (titulo, feitos, meta2, rodape) => `<div class="cm-dia"><b class="cm-dia-t">${titulo}</b>
      <div class="cm-dia-n">${meta2 == null ? feitos : `${feitos} de ${meta2}`}</div>
      ${meta2 == null ? '' : `<div class="cm-trilho"><span style="width:${meta2 ? Math.min(100, Math.round((feitos / meta2) * 100)) : 0}%"></span></div>`}
      <div class="peq apagado">${rodape}</div></div>`;
    const nomePessoa = pessoa ? primeiroNome((d.equipe.find((p) => p.id === pessoa) || {}).nome) : 'equipe';
    const hora = Number(new Date().toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit' }));
    const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    const dataLonga = new Date(`${hoje}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

    // ---- cada número e cada bloco (o arranjo da pessoa escolhe quais e em que ordem) ----
    const NUMEROS = {
      'n-conversas': () => `<a class="cartao cm-num escuro" href="#/conversas"><b>${conversasLigadas ? esperando.length : '—'}</b><span>${conversasLigadas ? `conversa${esperando.length === 1 ? '' : 's'} esperando resposta` : 'conversas: falta ligar o WhatsApp'}</span>
          <small>${maisAntiga ? `a mais antiga há ${esc(esperaTexto(maisAntiga.cliente_em))}` : conversasLigadas ? 'ninguém esperando' : ''}</small></a>`,
      'n-retornos': () => `<a class="cartao numero cm-num" href="#/vendas/hoje"><b>${retornos}</b><span>retorno${retornos === 1 ? '' : 's'} vencido${retornos === 1 ? '' : 's'} ou de hoje</span><small class="${retornos ? 'cm-alerta' : ''}">no pipeline</small></a>`,
      'n-aberto': () => `<a class="cartao numero cm-num" href="#/vendas/pipeline"><b>${dinheiro(emAberto).replace(/,\d{2}$/, '')}</b><span>em aberto no funil</span><small>${doFunil.length} oportunidade${doFunil.length === 1 ? '' : 's'}</small></a>`,
      'n-meta': () => `<a class="cartao numero cm-num" href="#/vendas/metas">${meta ? `<b>${pctMeta}%</b><span>da meta de ${esc(nomeMes)}</span>
            <div class="cm-trilho"><span style="width:${pctMeta}%"></span></div><small>${dinheiro(fechado)} de ${dinheiro(meta)}${comissao ? ` · comissão ${dinheiro(comissao)}` : ''}</small>`
          : `<b class="cm-num-txt">Meta de ${esc(nomeMes)}</b><span>ainda não definida</span><small>${fechado ? `${dinheiro(fechado)} fechado no mês · ` : ''}definir a meta e a comissão</small>`}</a>`,
      'n-fechado': () => `<a class="cartao numero cm-num" href="#/vendas/metas"><b>${dinheiro(fechado).replace(/,\d{2}$/, '')}</b><span>fechado em ${esc(nomeMes)}</span><small>${fechadas.length} ${plural(fechadas.length, 'venda', 'vendas')}</small></a>`,
      'n-propostas': () => `<a class="cartao numero cm-num" href="#/vendas/pipeline"><b>${propostas.length}</b><span>${plural(propostas.length, 'proposta esperando', 'propostas esperando')} resposta</span><small>${valorPropostas ? dinheiro(valorPropostas).replace(/,\d{2}$/, '') : 'proposta enviada ou negociação'}</small></a>`,
      'n-quentes': () => `<a class="cartao numero cm-num" href="#/vendas/pipeline"><b>${todosQuentes.length}</b><span>${plural(todosQuentes.length, 'contato quente', 'contatos quentes')}</span><small>mostraram interesse, ninguém falou ainda</small></a>`,
    };
    const BLOCOS = {
      responder: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Responder agora</h2><span class="peq apagado">quem escreveu e ainda não teve resposta</span><a class="cm-ver" href="#/conversas">Abrir Conversas</a></div>
          ${!conversasLigadas ? '<p class="apagado">As Conversas ainda não estão ligadas no banco.</p>'
            : esperando.length ? esperando.slice(0, 6).map((c) => {
              const e = empresas.get(c.empresa_id);
              return `<a class="cm-conv" href="#/conversas/${c.id}">${seloCanal(c.canal && c.canal.tipo)}
                <span class="cm-conv-txt"><span><b>${esc(c.nome || c.telefone || 'Sem nome')}</b>${e ? ` <span class="apagado">· ${esc(e.nome)}</span> ${seloSit(situacao.get(e.id))}` : ' <span class="selo neutro">sem cliente ligado</span>'}${!c.responsavel_id ? ' <span class="selo alerta">sem dono</span>' : ''}</span>
                <span class="peq apagado cm-corta">${esc(cortar(c.ultima_previa, 120))}</span></span>
                <span class="cm-espera">${esc(esperaTexto(c.cliente_em))}</span></a>`;
            }).join('') + (esperando.length > 6 ? `<p class="peq mt"><a href="#/conversas">Ver as outras ${esperando.length - 6}</a></p>` : '')
            : `<p class="apagado">Ninguém esperando resposta agora.${(rc.data || []).length ? '' : ' Quando o WhatsApp, o Instagram e o Messenger estiverem ligados, as mensagens aparecem aqui. <a href="#/conversas/canais">Ver como ligar</a>'}</p>`}
        </section>`,
      dia: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Sua lista do dia</h2><span class="peq apagado">as mesmas listas do Meu dia, com a meta por dia</span></div>
          <div class="cm-dias">
            ${linhaDoDia('Retornos do pipeline', retornos, null, `vencidos ou de hoje${dia.pipeline.feitos.length ? ` · ${dia.pipeline.feitos.length} feito${dia.pipeline.feitos.length === 1 ? '' : 's'} hoje` : ''}`)}
            ${linhaDoDia('Clientes inativos', dia.inativos.feitos.length, dia.inativos.meta, `${dia.inativos.total} na lista para reativar`)}
            ${linhaDoDia('Prospecção', dia.prospeccao.feitos.length, dia.prospeccao.meta, `${dia.prospeccao.total.toLocaleString('pt-BR')} que nunca compraram`)}
          </div>
          <div class="mt"><a class="btn" href="#/vendas/hoje">Abrir a lista completa do dia</a></div>
        </section>`,
      agenda: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Hoje na ${pessoa ? 'sua ' : ''}agenda</h2></div>
          ${agenda.length ? agenda.map((a) => `<div class="cm-ag"><b>${esc(a.hora || '—')}</b><span><b>${esc(a.titulo)}</b><br><span class="peq apagado">${esc(a.sub)}</span></span>${a.link}</div>`).join('')
            : '<p class="apagado">Nenhuma reunião nem retorno marcado para hoje.</p>'}
        </section>`,
      retornos: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Retornos para fazer</h2><span class="peq apagado">vencidos ou de hoje</span><a class="cm-ver" href="#/vendas/hoje">Abrir o Meu dia</a></div>
          ${dia.pipeline.vencidos.length ? dia.pipeline.vencidos.slice(0, 8).map((o) => `<a class="cm-quente cm-linha-lista" href="#/vendas/oportunidade/${o.id}">
              <span><b>${esc(nomeEmp(o) || o.titulo)}</b><span class="peq apagado"> · ${esc(o.proximo_contato_obs || o.titulo || '')}</span></span>
              <span class="peq ${diaDe(o.proximo_contato_em) < hoje ? 'cm-alerta' : 'apagado'}">${diaDe(o.proximo_contato_em) < hoje ? `desde ${esc(dataBR(o.proximo_contato_em))}` : `hoje, ${esc(horaBR(o.proximo_contato_em))}`}</span></a>`).join('')
              + (dia.pipeline.vencidos.length > 8 ? `<p class="peq mt"><a href="#/vendas/hoje">Ver os outros ${dia.pipeline.vencidos.length - 8}</a></p>` : '')
            : '<p class="apagado">Nenhum retorno vencido. Tudo em dia.</p>'}
        </section>`,
      propostas: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Propostas esperando resposta</h2><span class="peq apagado">as mais paradas primeiro</span><a class="cm-ver" href="#/vendas/pipeline">Ver pipeline</a></div>
          ${propostas.length ? propostas.slice(0, 8).map((o) => { const dd = diasDesde(o.ultima_interacao_em || o.criado_em); return `<a class="cm-quente cm-linha-lista" href="#/vendas/oportunidade/${o.id}">
              <span><b>${esc(nomeEmp(o) || o.titulo)}</b><span class="peq apagado"> · ${esc(NOME_ETAPA[o.etapa] || o.etapa)}${o.valor ? ` · ${esc(dinheiro(o.valor))}` : ''}</span></span>
              <span class="peq ${dd != null && dd > 7 ? 'cm-alerta' : 'apagado'}">${dd == null ? '' : dd === 0 ? 'conversaram hoje' : `${dd} ${plural(dd, 'dia', 'dias')} sem conversa`}</span></a>`; }).join('')
              + (propostas.length > 8 ? `<p class="peq mt"><a href="#/vendas/pipeline">Ver as outras ${propostas.length - 8}</a></p>` : '')
            : '<p class="apagado">Nenhuma proposta esperando resposta agora.</p>'}
        </section>`,
      funil: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>${pessoa ? 'Seu funil' : 'Funil da equipe'}</h2><a class="cm-ver" href="#/vendas/pipeline">Ver pipeline</a></div>
          ${porEtapa.map((x) => `<div class="cm-etapa"><div class="linha"><span>${esc(NOME_ETAPA[x.k])}</span><b style="margin-left:auto">${x.n}</b></div>
            <div class="cm-barra"><span style="width:${Math.max(x.n ? 3 : 0, Math.round((x.n / maior) * 100))}%"></span></div>${x.valor ? `<div class="peq apagado">${dinheiro(x.valor)}</div>` : ''}</div>`).join('')}
        </section>`,
      quentes: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Quentes agora</h2></div>
          <p class="peq apagado" style="margin-top:-6px">mostraram interesse e ninguém falou com eles ainda</p>
          ${quentes.length ? quentes.map((o) => `<a class="cm-quente" href="#/vendas/oportunidade/${o.id}"><b>${esc(nomeEmp(o) || o.titulo)}</b><span class="peq apagado">${esc(porque(o))}</span></a>`).join('')
            : '<p class="apagado">Ninguém novo por aqui agora.</p>'}
        </section>`,
      atalhos: () => `<section class="cartao cm-atalhos">
          <h2>Atalhos</h2>
          <button class="btn" type="button" data-cm-reuniao>Marcar reunião com Meet</button>
          <a class="btn" href="#/vendas/enviar-proposta">Enviar uma proposta (PDF)</a>
          <a class="btn" href="#/vendas/prospeccao">Prospecção</a>
          <a class="btn" href="#/vendas/rotas">Montar rota de visitas</a>
          <a class="btn" href="#/conversas/canais">Canais do WhatsApp e Instagram</a>
        </section>`,
      fechados: () => `<section class="cartao">
          <div class="linha cm-titulo"><h2>Fechados em ${esc(nomeMes)}</h2></div>
          ${fechadas.length ? fechadas.slice(0, 8).map((o) => `<a class="cm-quente" href="#/vendas/oportunidade/${o.id}"><b>${esc(nomeEmp(o) || o.titulo)}</b><span class="peq apagado">${o.valor ? esc(dinheiro(o.valor)) : 'sem valor'}${o.fechado_em ? ` · ${esc(dataBR(o.fechado_em))}` : ''}</span></a>`).join('')
            + `<p class="peq mt"><b>${esc(dinheiro(fechado))}</b> no mês</p>`
            : '<p class="apagado">Nenhuma venda fechada no mês ainda.</p>'}
        </section>`,
    };
    const numeros = visiveis(arranjo, 'numeros').filter((id) => NUMEROS[id]);
    const larga = visiveis(arranjo, 'larga').filter((id) => BLOCOS[id]);
    const estreita = visiveis(arranjo, 'estreita').filter((id) => BLOCOS[id]);

    el.innerHTML = `
      <div class="cab"><div><h1>${saudacao}, ${esc(pessoa ? nomePessoa : primeiroNome(ctx.perfil.nome))}</h1>
        <p class="sub">${esc(dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1))}. ${esperando.length ? 'Comece pelas conversas que estão esperando resposta.' : 'Sua lista do dia está logo abaixo.'}</p></div>
        <div class="acoes linha"><label class="peq" style="display:flex;gap:6px;align-items:center">Lista de
          <select id="cm-pessoa" data-busca="nao"><option value="">Toda a equipe</option>${d.equipe.filter((p) => p.papel === 'admin').map((p) => `<option value="${p.id}"${p.id === pessoa ? ' selected' : ''}>${esc(primeiroNome(p.nome))}</option>`).join('')}</select></label>
          <button class="btn" type="button" id="cm-arrumar" title="Escolher o que aparece no seu painel e a ordem">✎ Arrumar meu painel</button>
          <button class="btn pri" type="button" id="cm-nova">+ Nova oportunidade</button></div></div>

      ${blocoRepasses({ repasses: d.repasses || [], eu: ctx.perfil.id, ops, nomeDe: (id) => (d.equipe.find((p) => p.id === id) || {}).nome || '', compacto: true })}

      ${linhasDeNumeros(numeros).map((linha) => `<div class="cm-numeros" style="--n:${linha.length}">${linha.map((id) => NUMEROS[id]()).join('')}</div>`).join('')}

      ${larga.length || estreita.length ? `<div class="cm-colunas">
        ${larga.length ? `<div class="cm-principal">${larga.map((id) => BLOCOS[id]()).join('')}</div>` : ''}
        ${estreita.length ? `<div class="cm-lado">${estreita.map((id) => BLOCOS[id]()).join('')}</div>` : ''}
      </div>` : ''}`;

    const blocoRp = el.querySelector('.rp-bloco');
    if (blocoRp) ligarBlocoRepasses(blocoRp, () => render(ctx, el));
    el.querySelector('#cm-pessoa').addEventListener('change', (ev) => { est.pessoa = ev.target.value; desenhar(); });
    el.querySelector('#cm-nova').addEventListener('click', () => formOportunidade(ctx, d, {}, (o) => ctx.irPara(`#/vendas/oportunidade/${o.id}`)));
    el.querySelector('#cm-arrumar').addEventListener('click', () => janelaArrumar({
      janela, esc, avisar, titulo: 'Arrumar o meu painel do consultor', catalogo: CATALOGO_CONSULTOR, arranjo,
      aoSalvar: async (novo) => {
        arranjo = novo;
        const noBanco = await salvarArranjo(sb, 'consultor', ctx.perfil.id, novo);
        desenhar();
        avisar(noBanco ? 'Pronto! O seu painel ficou do seu jeito (em qualquer computador ou celular).' : 'Pronto! O seu painel ficou do seu jeito neste navegador.');
      },
    }));
    el.querySelector('[data-cm-reuniao]')?.addEventListener('click', async () => {
      const { carregarAgenda } = await import('./agenda-dados.js');
      const { abrirFormReuniao } = await import('./agenda-semana.js');
      abrirFormReuniao(ctx, await carregarAgenda(ctx), {}, () => render(ctx, el));
    });
  }
  desenhar();
  return null;
}
