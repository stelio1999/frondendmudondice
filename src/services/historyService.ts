import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const getSupabaseClient = (token: string) => {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_KEY!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    }
  );
};

export const saveHistory = async (
  userId: string,
  command: string,
  response: string,
  documentsUsed: string[],
  token: string,
  conversationId?: string
) => {
  const supabaseAuth = getSupabaseClient(token);

  const { data, error } = await supabaseAuth
    .from('ai_history')
    .insert({
      user_id: userId,
      command,
      response,
      documents_used: documentsUsed,
      conversation_id: conversationId,
    })
    .select()
    .single();

  if (error) {
    console.error('Erro ao guardar histórico:', error);
    throw new Error(error.message);
  }

  return data;
};

export const getHistoryByUser = async (
  userId: string,
  token: string,
  limit: number = 50
) => {
  const supabaseAuth = getSupabaseClient(token);

  const { data, error } = await supabaseAuth
    .from('ai_history')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data;
};

export const deleteHistory = async (
  historyId: string,
  userId: string,
  token: string
) => {
  const supabaseAuth = getSupabaseClient(token);

  const { data, error } = await supabaseAuth
    .from('ai_history')
    .delete()
    .eq('id', historyId)
    .eq('user_id', userId)
    .select('id');

  if (error) throw new Error('Não foi possível eliminar a entrada do histórico.');
  if (!data || data.length === 0) {
    throw new Error('Nada foi eliminado: falta a política DELETE em ai_history (execute correcao_supabase.sql).');
  }
  return true;
};

export const clearHistory = async (userId: string, token: string) => {
  const supabaseAuth = getSupabaseClient(token);

  const { error } = await supabaseAuth
    .from('ai_history')
    .delete()
    .eq('user_id', userId);

  if (error) throw new Error('Não foi possível limpar o histórico.');
  return true;
};

export const deleteConversation = async (conversationId: string, userId: string, token: string) => {
  const supabaseAuth = getSupabaseClient(token);

  const { data, error } = await supabaseAuth
    .from('ai_history')
    .delete()
    .eq('user_id', userId)
    .or(`conversation_id.eq.${conversationId},id.eq.${conversationId}`)
    .select('id');

  if (error) throw new Error('Não foi possível eliminar a conversa.');
  if (!data || data.length === 0) {
    throw new Error('Nada foi eliminado: falta a política DELETE em ai_history (execute correcao_supabase.sql).');
  }
  return true;
};
