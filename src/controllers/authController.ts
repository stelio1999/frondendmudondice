import { Request, Response } from 'express';
import { supabase } from '../config/supabase';

export const register = async (req: Request, res: Response) => {
  const { email, password, fullName } = req.body;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName || '',
      },
    },
  });

  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json({ user: data.user, session: data.session });
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return res.status(401).json({ error: error.message });

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', data.user.id)
    .single();

  res.json({
    user: data.user,
    session: data.session,
    profile: profile || { role: 'student', full_name: '' }
  });
};

export const logout = async (req: Request, res: Response) => {
  const { error } = await supabase.auth.signOut();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Logout efetuado com sucesso.' });
};

export const getUser = async (req: Request, res: Response) => {
  const { data: user, error } = await supabase.auth.getUser(
    req.headers.authorization?.split(' ')[1]
  );
  if (error) return res.status(401).json({ error: error.message });

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, email')
    .eq('id', user.user.id)
    .single();

  res.json({
    user: user.user,
    profile: profile || { role: 'student', full_name: '', email: user.user.email }
  });
};

export const getProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const token = req.supabaseToken;

    const { createClient } = require('@supabase/supabase-js');
    const supabaseAuth = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_KEY!,
      {
        global: { headers: { Authorization: `Bearer ${token}` } }
      }
    );

    const { data, error } = await supabaseAuth
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) throw new Error(error.message);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
