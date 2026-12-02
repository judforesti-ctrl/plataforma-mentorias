-- 87. Certificados: texto livre no verso (pedido da Cintia/Juliana, 02/12/2026).
-- Programa fora do roteiro de sempre: a pasta pode ter um texto escrito à mão para o verso, além (ou no lugar) dos módulos.
-- Cada módulo da lista ganhou a marca "mostrar" dentro do próprio jsonb `modulos` (sem a marca = aparece, como antes);
-- por isso o único campo novo é o texto.
-- Pode rodar de novo sem problema.

alter table public.cert_pastas add column if not exists verso_texto text;

comment on column public.cert_pastas.verso_texto is
  'Texto livre do verso do certificado (opcional). Linhas que começam com "-" viram itens de lista. Aparece abaixo dos módulos marcados.';
