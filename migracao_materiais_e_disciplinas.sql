-- Executar uma vez no SQL Editor do Supabase.

-- 1. Disciplina de cada documento (permite contar e organizar as cadeiras com exatidão)
ALTER TABLE documents ADD COLUMN IF NOT EXISTS subject TEXT;
CREATE INDEX IF NOT EXISTS idx_documents_subject ON documents(subject);

-- 2. Materiais partilhados: qualquer utilizador autenticado pode ler os documentos
--    carregados pelos professores. Sem isto, os estudantes não veem nenhum material
--    e a Mudondice responde que não há conteúdo.
DROP POLICY IF EXISTS "Usuários podem ver seus próprios documentos" ON documents;

CREATE POLICY "Utilizadores autenticados podem ver os materiais"
  ON documents
  FOR SELECT
  TO authenticated
  USING (true);

-- Inserir, atualizar e eliminar continuam limitados ao dono do documento
-- (as políticas existentes mantêm-se) e, na API, apenas a professores.
