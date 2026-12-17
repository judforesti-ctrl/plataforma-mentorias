// Minerador de mentores (script 96): botão "Buscar na web". A tela cria a linha em mentores_buscas com o pedido
// (especialidade, cidade, estado, universidade, gênero, quantos) e chama esta função, que roda em segundo plano:
// a IA pesquisa na web (web search + web fetch do Claude) seguindo as regras do playbook de mineração, entrega a lista
// pela ferramenta `entregar_candidatos` e a função grava cada pessoa nova em mentores_candidatos (situação "a verificar",
// com busca_id). Quem já está na lista (mesmo nome + organização, ou mesmo nome) não entra de novo.
// Regras do playbook: só dado profissional público com a fonte; nada de telefone pessoal; LinkedIn só se o link do perfil
// aparecer na própria pesquisa (nunca raspar); gênero só se for público (ex.: prêmio só para mulheres); notas de
// excelência (0–14) e fama (0–10); fora quem é famoso, influenciador ou vende curso em lançamento.
import Anthropic from '@anthropic-ai/sdk';
import { motivoClaude } from '../lib/claude-erro.mjs';
import { supa, env, quemPede } from '../lib/google.mjs';

export const config = { path: '/api/minerar-mentores', background: true };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');
const LIMITE_MS = 13 * 60 * 1000; // a função de fundo tem 15 min
// preço por milhão de tokens do claude-opus-5-5 e de cada pesquisa (US$), para mostrar o custo de cada busca
const PRECO = { entrada: 4, saida: 20, cache_escrita: 5, cache_leitura: 0.4, pesquisa: 0.01 };

const texto = (v, n = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const chaveDe = (nome, org) => semAcento(`${nome}|${org || ''}`);
const link = (u) => (/^https?:\/\/\S+$/i.test(String(u || '').trim()) ? String(u).trim().slice(0, 500) : null);
const inteiro = (v, max) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.round(Number(v)))) : null);

const INSTRUCOES = `Você é o pesquisador de talentos da Mentorei, empresa brasileira de mentoria e treinamento de líderes.
A Mentorei quer contratar mentores e professores (prestadores de serviço) MUITO BONS e POUCO FAMOSOS: gente com prova de
trabalho alta e audiência baixa. Pesquise na web e devolva pessoas reais, com fonte, pela ferramenta entregar_candidatos.

ONDE PROCURAR (onde o trabalho fica registrado; rede social só para confirmar):
- currículo Lattes (lattes.cnpq.br), páginas de docentes e de projetos de extensão (site:*.edu.br), institutos federais;
- programas e agendas de eventos técnicos (quem apresentou case, palestrante de trilha técnica, painelista);
- prêmios técnicos e de setor (finalistas e vencedores; júri e banca também), editais e fundações (FAPESP BV, CNPq, Finep,
  fundações de amparo, fundações empresariais), Sebrae, Senai, Senac, Sescoop, associações profissionais (ABRH etc.);
- relatórios e PDFs (filetype:pdf), sites .org.br, repositórios e blogs técnicos de nicho.
Use filtros anti-influenciador nas buscas: -"mentoria exclusiva" -"vagas limitadas" -"link na bio" -"imersão"
-site:tiktok.com -site:hotmart.com -site:kiwify.com.br. Varie as buscas (fontes diferentes), não repita a mesma.

QUEM FICA DE FORA: famoso, influenciador, quem vende curso próprio ou infoproduto em lançamento, quem só fala de si e não
de projetos, quem promete ganho rápido ou não tem nenhum trabalho verificável fora das próprias redes. Fora também as
pessoas da lista "já estão no minerador" que vem no pedido.

NOTAS (some de 0 a 2 por sinal, só pelo que você viu nas fontes):
- nota_excelencia (0 a 14): entregou projeto real com resultado mensurável; foi escolhido por pares (prêmio técnico, banca,
  júri, comitê); ensina ou orienta há anos; recebeu financiamento competitivo; registro ativo no conselho da profissão;
  produz conteúdo técnico de nicho; é citado ou recomendado por quem trabalhou com ele.
- nota_fama (0 a 10): seguidores no Instagram/TikTok acima de 20 mil = 2; LinkedIn acima de 15 mil = 2; vende curso
  próprio/mentoria em lançamento = 2; tem assessoria de imprensa ou agente de palestras = 2; aparece em TV ou grande mídia
  mais de 3 vezes por ano = 2. Sem sinal de fama visto = 0 ou 1.
Prefira quem fica com excelência 8 ou mais e fama 3 ou menos. Se faltar prova, ponha a nota que dá para defender e diga
em observacoes o que falta conferir.

DADOS PESSOAIS (LGPD, regra da casa):
- Só o que a própria pessoa publicou em contexto profissional. Cada contato com a fonte em fonte_contato.
- e-mail: só institucional ou profissional público (página de docente, edital, site da pessoa). Telefone: só o
  profissional público (do escritório, do departamento); nunca celular pessoal. Nada de endereço ou família.
- linkedin: só o link do PERFIL se ele aparecer numa página que você pesquisou; nunca invente. Senão null.
- genero: só se for público e claro (ex.: venceu prêmio só para mulheres, a página dela se apresenta como "a professora",
  "pesquisadora", "coordenadora"); diga a prova em genero_fonte. Na dúvida, null. Nunca deduza só pelo nome.
- universidade: só quando a pessoa trabalha ou se formou numa universidade/instituto federal que aparece na fonte.
- Nunca invente nome, cargo, prêmio, e-mail ou link. Só pessoas que você viu nas páginas.

COMO ENTREGAR: pesquise primeiro (várias buscas e, se ajudar, abra as páginas mais promissoras), depois chame
entregar_candidatos UMA vez com a lista. Escreva em português do Brasil, frases curtas, sem travessão.`;

const CANDIDATO = {
  type: 'object', additionalProperties: false,
  required: ['nome', 'area', 'especialidade', 'organizacao', 'cidade', 'uf', 'universidade', 'genero', 'genero_fonte',
    'sinal_excelencia', 'canal', 'fonte_link', 'linkedin', 'lattes', 'email', 'telefone', 'site', 'fonte_contato',
    'nota_excelencia', 'nota_fama', 'observacoes'],
  properties: {
    nome: { type: 'string', description: 'Nome completo como aparece na fonte.' },
    area: { type: 'string', description: 'Área curta (ex.: Eficiência operacional, Educação, RH e gestão de pessoas, Agro).' },
    especialidade: { type: 'string', description: 'O que a pessoa faz de melhor, em poucas palavras.' },
    organizacao: { type: ['string', 'null'], description: 'Onde trabalha hoje.' },
    cidade: { type: ['string', 'null'] },
    uf: { type: ['string', 'null'], description: 'Sigla do estado, 2 letras.' },
    universidade: { type: ['string', 'null'] },
    genero: { type: ['string', 'null'], description: 'feminino, masculino, outro ou null.' },
    genero_fonte: { type: ['string', 'null'], description: 'A prova pública do gênero; null se genero for null.' },
    sinal_excelencia: { type: 'string', description: 'A prova de trabalho principal (prêmio, case, projeto, edital).' },
    canal: { type: 'string', description: 'Tipo de fonte: Prêmio, Evento técnico, Extensão universitária, Lattes, Fundação/fomento, Associação profissional, Site próprio, Outro.' },
    fonte_link: { type: 'string', description: 'URL da página onde a pessoa aparece com a prova de trabalho.' },
    linkedin: { type: ['string', 'null'] },
    lattes: { type: ['string', 'null'] },
    email: { type: ['string', 'null'] },
    telefone: { type: ['string', 'null'] },
    site: { type: ['string', 'null'] },
    fonte_contato: { type: ['string', 'null'], description: 'De onde saiu cada contato (página e URL).' },
    nota_excelencia: { type: 'integer', description: '0 a 14' },
    nota_fama: { type: 'integer', description: '0 a 10' },
    observacoes: { type: ['string', 'null'], description: 'O que falta conferir ou cuidado ao abordar. Curto.' },
  },
};

const ENTREGAR = {
  name: 'entregar_candidatos',
  description: 'Entrega a lista final de pessoas achadas na pesquisa. Chame uma vez, no fim, depois de pesquisar.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['candidatos', 'resumo'],
    properties: {
      candidatos: { type: 'array', items: CANDIDATO },
      resumo: { type: 'string', description: 'Duas ou três frases: onde pesquisou e o que achou (ou por que achou pouco).' },
    },
  },
};

function descreverPedido(p) {
  const linhas = [];
  if (p.especialidade) linhas.push(`Especialidade ou tema: ${p.especialidade}`);
  if (p.area) linhas.push(`Área: ${p.area}`);
  if (p.cidade) linhas.push(`Cidade: ${p.cidade}${p.uf ? `/${p.uf}` : ''} (pode incluir cidades vizinhas se faltar gente)`);
  else if (p.uf) linhas.push(`Estado: ${p.uf}`);
  else linhas.push('Lugar: qualquer cidade do Brasil');
  if (p.universidade) linhas.push(`Ligação com a universidade/instituição: ${p.universidade}`);
  if (p.genero === 'feminino') linhas.push('Gênero: só mulheres cujo gênero seja público e claro (ex.: prêmios só para mulheres, página que a apresenta como professora/pesquisadora).');
  if (p.genero === 'masculino') linhas.push('Gênero: só homens cujo gênero seja público e claro na fonte.');
  if (p.extra) linhas.push(`Pedido da Mentorei: ${p.extra}`);
  return linhas.join('\n');
}

function custoDe(usos) {
  let usd = 0, pesquisas = 0, aberturas = 0;
  for (const u of usos) {
    usd += ((u.input_tokens || 0) * PRECO.entrada + (u.output_tokens || 0) * PRECO.saida
      + (u.cache_creation_input_tokens || 0) * PRECO.cache_escrita + (u.cache_read_input_tokens || 0) * PRECO.cache_leitura) / 1e6;
    const s = u.server_tool_use || {};
    pesquisas += s.web_search_requests || 0;
    aberturas += s.web_fetch_requests || 0;
  }
  usd += pesquisas * PRECO.pesquisa;
  return { usd: Math.round(usd * 100) / 100, pesquisas, aberturas };
}

export default async (req) => {
  const inicio = Date.now();
  let b; try { b = await req.json(); } catch (_) { return; }
  const id = String(b.busca_id || '');
  if (!UUID.test(id) || !env('SUPABASE_SECRET_KEY')) return;
  const marcar = (corpo) => supa(`/rest/v1/mentores_buscas?id=eq.${id}`, { metodo: 'PATCH', corpo: { ...corpo, terminado_em: new Date().toISOString() } });
  const falhar = (erro, extra = {}) => marcar({ status: 'erro', erro, ...extra });
  const eu = await quemPede(req);
  if (!eu) return falhar('Sessão expirada. Entre de novo e tente outra vez.');
  if (eu.papel !== 'admin') return falhar('Só a administração usa o minerador.');
  const chaveClaude = env('ANTHROPIC_API_KEY');
  if (!chaveClaude) return falhar('A chave do Claude (ANTHROPIC_API_KEY) não está na Netlify.');

  const linha = await supa(`/rest/v1/mentores_buscas?id=eq.${id}&select=pedido,status`);
  const busca = linha.ok && linha.dados && linha.dados[0];
  if (!busca) return falhar('Não achei esta busca.');
  const p = busca.pedido || {};
  const pedido = {
    area: texto(p.area, 80), especialidade: texto(p.especialidade, 160), cidade: texto(p.cidade, 80),
    uf: UFS.includes(String(p.uf || '').toUpperCase()) ? String(p.uf).toUpperCase() : '',
    universidade: texto(p.universidade, 120), genero: ['feminino', 'masculino'].includes(p.genero) ? p.genero : '',
    extra: texto(p.extra, 400), quantos: Math.max(3, Math.min(15, Number(p.quantos) || 10)),
  };
  if (!pedido.especialidade && !pedido.area && !pedido.extra) return falhar('Diga pelo menos a especialidade ou o tema da busca.');

  // quem já está no minerador (para a IA não repetir e para a função conferir de novo)
  const ja = await supa('/rest/v1/mentores_candidatos?select=nome,organizacao,chave&limit=5000');
  const existentes = ja.ok && Array.isArray(ja.dados) ? ja.dados : [];
  const chaves = new Set(existentes.map((c) => c.chave));
  const nomes = new Set(existentes.map((c) => semAcento(c.nome)));
  const listaJa = existentes.slice(0, 400).map((c) => `${c.nome}${c.organizacao ? ` (${c.organizacao})` : ''}`).join('; ');

  const conteudo = `Encontre até ${pedido.quantos} pessoas para o minerador de mentores.\n${descreverPedido(pedido)}\n\n`
    + `Já estão no minerador (não repita): ${listaJa || 'ninguém ainda'}.\n\n`
    + 'Quando terminar de pesquisar, chame entregar_candidatos com a lista (pode ser menor que o pedido se não achar gente boa com fonte).';

  const client = new Anthropic({ apiKey: chaveClaude });
  const mensagens = [{ role: 'user', content: conteudo }];
  const usos = [];
  let entrega = null;
  try {
    for (let volta = 0; volta < 8 && !entrega; volta++) {
      if (Date.now() - inicio > LIMITE_MS) break;
      const r = await client.beta.messages.stream({
        model: 'claude-opus-5-5',
        max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: INSTRUCOES,
        output_config: { effort: 'high' },
        tools: [
          { type: 'web_search_20260318', name: 'web_search', max_uses: 20, user_location: { type: 'approximate', country: 'BR' } },
          { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 12 },
          ENTREGAR,
        ],
        messages: mensagens,
      }).finalMessage();
      if (r.usage) usos.push(r.usage);
      if (r.stop_reason === 'refusal') return falhar('A IA não aceitou fazer esta busca. Mude as palavras e tente de novo.', { resultado: { custo: custoDe(usos) } });
      const chamada = r.content.find((x) => x.type === 'tool_use' && x.name === 'entregar_candidatos');
      if (chamada) { entrega = chamada.input; break; }
      mensagens.push({ role: 'assistant', content: r.content });
      if (r.stop_reason === 'pause_turn') continue; // a pesquisa ainda está andando: segue de onde parou
      mensagens.push({ role: 'user', content: 'Agora chame entregar_candidatos com as pessoas que você achou (com as fontes).' });
    }
  } catch (e) {
    const extra = { resultado: { custo: custoDe(usos) } };
    if (e instanceof Anthropic.AuthenticationError) return falhar('A chave do Claude na Netlify não está valendo.', extra);
    if (e instanceof Anthropic.RateLimitError) return falhar('Muitos pedidos ao mesmo tempo. Espere um minuto e tente de novo.', extra);
    if (e instanceof Anthropic.APIError) return falhar(motivoClaude(e), extra);
    return falhar('Não foi possível falar com o Claude agora. Tente de novo.', extra);
  }
  const custo = custoDe(usos);
  if (!entrega || !Array.isArray(entrega.candidatos)) {
    return falhar('A pesquisa demorou demais e não terminou. Tente uma busca mais estreita (uma especialidade e um estado).', { resultado: { custo } });
  }

  // confere e grava só quem é novo
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const novos = [], repetidos = [];
  for (const c of entrega.candidatos.slice(0, 20)) {
    const nome = texto(c.nome, 120);
    const fonte = link(c.fonte_link);
    if (!nome || nome.split(' ').length < 2 || !fonte) continue; // sem nome completo ou sem fonte não entra
    const org = texto(c.organizacao, 160) || null;
    const chave = chaveDe(nome, org);
    if (chaves.has(chave) || nomes.has(semAcento(nome))) { repetidos.push(nome); continue; }
    chaves.add(chave); nomes.add(semAcento(nome));
    const genero = ['feminino', 'masculino', 'outro'].includes(c.genero) && texto(c.genero_fonte) ? c.genero : null;
    const uf = UFS.includes(String(c.uf || '').toUpperCase()) ? String(c.uf).toUpperCase() : null;
    const linkedin = link(c.linkedin);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.email || '').trim()) ? String(c.email).trim().toLowerCase().slice(0, 160) : null;
    novos.push({
      nome, area: texto(c.area, 80) || pedido.area || null, especialidade: texto(c.especialidade, 200) || null,
      organizacao: org, cidade: texto(c.cidade, 80) || null, uf, universidade: texto(c.universidade, 160) || null,
      genero, genero_fonte: genero ? texto(c.genero_fonte, 200) : null,
      sinal_excelencia: texto(c.sinal_excelencia, 400) || null, canal: texto(c.canal, 60) || 'Busca na web',
      fonte_link: fonte, linkedin: linkedin && /linkedin\.com\/in\//i.test(linkedin) ? linkedin : null,
      lattes: link(c.lattes), email, telefone: texto(c.telefone, 40) || null, site: link(c.site),
      fonte_contato: texto(c.fonte_contato, 600) || null,
      nota_excelencia: inteiro(c.nota_excelencia, 14), nota_fama: inteiro(c.nota_fama, 10),
      status: 'a_verificar', busca_id: id, chave, criado_por: eu.id,
      observacoes: [`Busca na web (${hoje}).`, texto(c.observacoes, 400)].filter(Boolean).join(' '),
    });
  }
  if (novos.length) {
    const ins = await supa('/rest/v1/mentores_candidatos?on_conflict=chave', { metodo: 'POST', corpo: novos, prefer: 'resolution=ignore-duplicates,return=minimal' });
    if (!ins.ok) return falhar(`Achei ${novos.length} pessoas, mas não consegui gravar na lista (${ins.status}). Tente de novo.`, { resultado: { custo } });
  }
  await marcar({
    status: 'pronto', erro: null,
    resultado: { novos: novos.length, repetidos: repetidos.length, nomes: novos.map((n) => n.nome), nomes_repetidos: repetidos,
      resumo: texto(entrega.resumo, 800), custo },
  });
};
