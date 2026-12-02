import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';

export const requireTeacher = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;

    if (!userId || !token) {
      return res.status(401).json({ error: 'Não autenticado.' });
    }

    const supabaseAuth = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_KEY!,
      {
        global: { headers: { Authorization: `Bearer ${token}` } }
      }
    );

    const { data: profile, error } = await supabaseAuth
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    if (error || !profile) {
      return res.status(403).json({ error: 'Perfil não encontrado.' });
    }

    if (profile.role !== 'teacher' && profile.role !== 'admin') {
      return res.status(403).json({
        error: 'Apenas professores podem realizar esta ação.',
        code: 'NOT_A_TEACHER'
      });
    }

    (req as any).userRole = profile.role;
    next();
  } catch (error: any) {
    console.error('Erro no requireTeacher:', error.message);
    res.status(500).json({ error: 'Erro ao verificar permissões.' });
  }
};
