-- "Qual é o seu perfil de líder?" com as 4 letras (20/12/2026, pedido da Juliana): o laudo mostra o código de 4 letras
-- (E/I, S/N, T/F, J/P) com a porcentagem de cada lado, os nomes novos dos 16 perfis em 4 grupos (Estrategistas NT, Idealistas NF,
-- Guardiões SJ, Artesãos SP) e uma ilustração de cada perfil em duas versões (mulher e homem). A pessoa escolhe, se quiser,
-- como o laudo fala com ela (ela, ele ou neutro).
-- 1) perfis_lider.genero: f | m | n, para a equipe e o RH verem o mesmo nome e a mesma ilustração que a pessoa viu.
-- 2) perfis_lider_rh devolve também o gênero (a função é recriada porque o retorno muda; não apaga dado nenhum).
-- 3) Ficha MNT-LID-11 no arsenal com o texto novo.
-- Pode rodar de novo sem problema.

alter table public.perfis_lider add column if not exists genero text not null default 'n';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'perfis_lider_genero_check') then
    alter table public.perfis_lider add constraint perfis_lider_genero_check check (genero in ('f', 'm', 'n'));
  end if;
end $$;

drop function if exists public.perfis_lider_rh(uuid);
create function public.perfis_lider_rh(p_empresa uuid)
returns table (id uuid, criado_em timestamptz, nome text, cargo text, turma text, codigo text, perfil text, perfil_nome text, familia text, genero text)
language sql stable security definer set search_path = public as $$
  select p.id, p.criado_em, p.nome, p.cargo, t.nome, p.codigo, p.perfil, p.perfil_nome, p.familia, p.genero
    from perfis_lider p left join turmas t on t.id = p.turma_id
   where p.empresa_id = p_empresa and p.copia_rh
     and (eh_admin() or eh_rh_da_empresa(p_empresa))
   order by p.criado_em desc;
$$;
revoke all on function public.perfis_lider_rh(uuid) from public;
grant execute on function public.perfis_lider_rh(uuid) to authenticated;

update public.ferramentas
   set dados = dados
     || jsonb_build_object(
       'resumo', 'Autoavaliação online com 60 frases de situações de liderança (régua de 7 pontos, de discordo totalmente a concordo totalmente), cerca de 10 minutos. O resultado é o código de 4 letras (E ou I, S ou N, T ou F, J ou P), o mesmo usado no MBTI e no 16Personalities, com a porcentagem de cada lado, mais o termômetro da pressão. São 16 perfis com nomes da Mentorei em 4 grupos (Estrategistas NT, Idealistas NF, Guardiões SJ e Artesãos SP), cada um com a sua ilustração. Laudo completo: o perfil, como se comunica e gosta que falem com ele, feedback, liderando e sendo liderado, conflito e pressão, forças, pontos de atenção para líderes (a força que vira risco e o que treinar), plano de 30 dias, próxima ferramenta indicada e a página "Como trabalhar comigo" para mostrar à equipe. Também é aberta ao público pelo link ou QR code: a pessoa deixa nome, e-mail, WhatsApp e cargo (chegam em Vendas › Pessoa física), recebe o laudo no e-mail e escolhe se manda uma cópia do resultado para a Mentorei e, pelo link de uma turma, para o RH da empresa.',
       'entregavel', 'As 4 letras com a porcentagem de cada lado, o perfil (1 de 16) com a ilustração e o grupo, o termômetro da pressão e o laudo completo com pontos de atenção para líderes, plano de 30 dias e a página "Como trabalhar comigo"; na plataforma, guardado na ficha do mentorado; para o público, na tela, em PDF e no e-mail, com a cópia opcional para a Mentorei e para o RH.',
       'como_aplicar', jsonb_build_array(
         'Envie a ferramenta pela plataforma antes da sessão (ou o link da turma antes do encontro) e peça que a pessoa responda pensando em como age de verdade, não em como gostaria de agir.',
         'Abram o laudo juntos: em que frases do perfil ela se reconhece? Em quais não?',
         'Olhem os 2 pontos de atenção: quando essa força passou do ponto nos últimos 30 dias? Quem sentiu?',
         'Escolham um passo do plano de 30 dias e marquem a data na agenda.',
         'Peça que ela mostre a página "Como trabalhar comigo" para alguém da equipe e traga a reação para a próxima sessão.',
         'Em turmas: divida a turma pelas letras (E de um lado, I do outro; depois S e N, T e F, J e P) e monte grupos misturando os 4 grupos de perfis (Gestão › Perfis de liderança).'),
       'palavras_chave', case when coalesce(dados -> 'palavras_chave', '[]'::jsonb) ? 'código de 4 letras' then dados -> 'palavras_chave'
         else coalesce(dados -> 'palavras_chave', '[]'::jsonb) || '["código de 4 letras", "ENTJ", "INTJ", "ENFP", "ISTJ", "16 tipos"]'::jsonb end),
       atualizado_em = now()
 where id = 'MNT-LID-11';
