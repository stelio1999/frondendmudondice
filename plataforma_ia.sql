-- =============================================
-- BANCO DE DADOS – IA Educativa (Moçambique)
-- =============================================

-- 1. Tabela principal: documents
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL,                 -- MIME type (ex: application/pdf)
  file_size INTEGER,                      -- tamanho em bytes (opcional)
  extracted_text TEXT,                    -- texto extraído do documento
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Índices para melhor performance
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents(created_at DESC);

-- 3. Índice para pesquisa full‑text (em extracted_text e title)
CREATE INDEX IF NOT EXISTS idx_documents_search ON documents 
  USING GIN (to_tsvector('portuguese', COALESCE(extracted_text, '') || ' ' || COALESCE(title, '')));

-- 4. Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 5. Políticas RLS (Row Level Security)
-- Ativar RLS na tabela
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- Política: SELECT – cada utilizador vê apenas os seus documentos
CREATE POLICY "Usuários podem ver seus próprios documentos"
  ON documents
  FOR SELECT
  USING (auth.uid() = user_id);

-- Política: INSERT – utilizador só pode inserir documentos com o seu próprio user_id
CREATE POLICY "Usuários podem inserir seus próprios documentos"
  ON documents
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Política: UPDATE – utilizador só pode atualizar os seus documentos
CREATE POLICY "Usuários podem atualizar seus próprios documentos"
  ON documents
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Política: DELETE – utilizador só pode eliminar os seus documentos
CREATE POLICY "Usuários podem eliminar seus próprios documentos"
  ON documents
  FOR DELETE
  USING (auth.uid() = user_id);

-- 6. (Opcional) Função para pesquisa de documentos por texto
-- Retorna documentos do utilizador atual que contenham a palavra‑chave
CREATE OR REPLACE FUNCTION search_my_documents(search_query TEXT)
RETURNS SETOF documents
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT *
  FROM documents
  WHERE user_id = auth.uid()
    AND to_tsvector('portuguese', COALESCE(extracted_text, '') || ' ' || COALESCE(title, '')) 
        @@ plainto_tsquery('portuguese', search_query)
  ORDER BY created_at DESC;
$$;

-- 7. (Opcional) Tabela para histórico de comandos IA (para auditoria ou melhoria)
CREATE TABLE IF NOT EXISTS ai_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  command TEXT NOT NULL,
  response TEXT NOT NULL,
  documents_used UUID[],                     -- IDs dos documentos usados como contexto
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Políticas RLS para ai_history
ALTER TABLE ai_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários podem ver seu próprio histórico"
  ON ai_history FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Usuários podem inserir seu próprio histórico"
  ON ai_history FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Índice para histórico
CREATE INDEX IF NOT EXISTS idx_ai_history_user_id ON ai_history(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_history_created_at ON ai_history(created_at DESC);