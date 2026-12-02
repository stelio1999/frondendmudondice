import JSZip from 'jszip';
import { supabase } from '../config/supabase';
import { uploadFile } from './uploadService';
import mammoth from 'mammoth';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
dotenv.config();

let pdfParseModule: any = null;
try {
  pdfParseModule = require('pdf-parse');
} catch (err) {
  console.error('Erro ao carregar pdf-parse:', err);
}

import PDFParser from 'pdf2json';

const getSupabaseClient = (token: string) => {
  const { createClient } = require('@supabase/supabase-js');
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

const extractPDFWithParse = async (buffer: Buffer): Promise<string> => {
  if (!pdfParseModule) return '';

  try {
    // pdf-parse v1: função. v2: classe PDFParse.
    if (typeof pdfParseModule === 'function') {
      const data = await pdfParseModule(buffer);
      return data.text || '';
    }

    const PDFParse = pdfParseModule.PDFParse || pdfParseModule.default?.PDFParse;
    if (!PDFParse) {
      console.warn('API do pdf-parse não reconhecida:', Object.keys(pdfParseModule));
      return '';
    }

    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      return result.text || '';
    } finally {
      await parser.destroy().catch(() => {});
    }
  } catch (error: any) {
    console.error('Erro no pdf-parse:', error.message);
    return '';
  }
};

const extractPDFWithJson = async (buffer: Buffer): Promise<string> => {
  return new Promise((resolve) => {
    try {
      const pdfParser = new PDFParser();

      const timeout = setTimeout(() => {
        console.warn('Timeout na extração com pdf2json');
        resolve('');
      }, 30000);

      pdfParser.on('pdfParser_dataError', (errData: any) => {
        console.error('Erro no pdf2json:', errData.parserError);
        clearTimeout(timeout);
        resolve('');
      });

      pdfParser.on('pdfParser_dataReady', (pdfData: any) => {
        clearTimeout(timeout);
        try {
          let fullText = '';
          if (pdfData && pdfData.Pages) {
            for (const page of pdfData.Pages) {
              if (page.Texts) {
                for (const text of page.Texts) {
                  if (text.R && text.R.length > 0) {
                    for (const line of text.R) {
                      if (line.T) {
                        let piece = line.T as string;
                        try { piece = decodeURIComponent(piece); } catch { piece = piece.replace(/%20/g, ' '); }
                        fullText += piece + ' ';
                      }
                    }
                  }
                }
                fullText += '\n';
              }
            }
          }
          resolve(fullText.trim());
        } catch (err) {
          console.error('Erro ao processar dados do pdf2json:', err);
          resolve('');
        }
      });

      pdfParser.parseBuffer(buffer);

    } catch (error: any) {
      console.error('Erro ao iniciar pdf2json:', error.message);
      resolve('');
    }
  });
};

const extractPDFText = async (buffer: Buffer): Promise<string> => {

  let text = await extractPDFWithParse(buffer);
  if (text && text.length > 10) {
    return text;
  }

  text = await extractPDFWithJson(buffer);
  if (text && text.length > 10) {
    return text;
  }

  console.warn('Todas as tentativas de extração falharam');
  return '';
};

const extractDOCXText = async (buffer: Buffer): Promise<string> => {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || '';
  } catch (error: any) {
    console.error('Erro ao extrair DOCX:', error.message);
    return '';
  }
};

const extractPPTXText = async (buffer: Buffer): Promise<string> => {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const slideNumber = (name: string) => Number(name.match(/slide(\d+)\.xml$/)?.[1] || 0);
    const slides = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => slideNumber(a) - slideNumber(b));

    const parts: string[] = [];
    for (const name of slides) {
      const xml = await zip.files[name].async('string');
      const lines = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) =>
        m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      );
      if (lines.length) parts.push(`Slide ${slideNumber(name)}\n${lines.join('\n')}`);
    }
    return parts.join('\n\n');
  } catch (error) {
    console.error('Erro ao extrair PPTX:', (error as Error).message);
    return '';
  }
};

const extractTextFile = (buffer: Buffer): string => {
  try {
    const text = buffer.toString('utf-8');
    return text;
  } catch (error: any) {
    console.error('Erro ao ler ficheiro de texto:', error.message);
    return '';
  }
};

export const createDocument = async (
  userId: string,
  file: Express.Multer.File,
  title: string,
  token: string,
  subject = ''
) => {

  file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');

  let fileUrl: string;
  try {
    fileUrl = await uploadFile(file.buffer, file.originalname);
  } catch (error: any) {
    console.error('Erro no upload para Cloudinary:', error.message);
    throw new Error(`Falha no upload: ${error.message}`);
  }

  let extractedText = '';

  try {
    if (file.mimetype === 'application/pdf') {
      extractedText = await extractPDFText(file.buffer);
    } else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      extractedText = await extractDOCXText(file.buffer);
    } else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
      extractedText = await extractPPTXText(file.buffer);
    } else if (file.mimetype.includes('text/')) {
      extractedText = extractTextFile(file.buffer);
    } else if (file.mimetype.includes('image/')) {
      extractedText = '';
    } else {
      extractedText = '';
    }
  } catch (error: any) {
    console.error('Erro durante extração de texto:', error.message);
    extractedText = '';
  }

  if (!extractedText || extractedText.trim().length === 0) {
    console.warn(`Nenhum texto extraído do ficheiro ${file.originalname}`);
  } else {
  }

  const supabaseAuth = getSupabaseClient(token);

  const { data, error } = await supabaseAuth
    .from('documents')
    .insert({
      user_id: userId,
      title,
      subject: subject || null,
      file_url: fileUrl,
      file_type: file.mimetype,
      file_size: file.size,
      extracted_text: extractedText || null,
    })
    .select()
    .single();

  if (error) {
    console.error('Erro ao inserir no Supabase:', error);
    throw new Error(error.message);
  }

  return data;
};

export const getDocumentsByUser = async (userId: string, token: string) => {
  const supabaseAuth = getSupabaseClient(token);
  const { data, error } = await supabaseAuth
    .from('documents')
    .select('id, title, subject, file_url, file_type, file_size, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
};

export const getDocumentById = async (docId: string, userId: string, token: string) => {
  const supabaseAuth = getSupabaseClient(token);
  const { data, error } = await supabaseAuth
    .from('documents')
    .select('*')
    .eq('id', docId)
    .eq('user_id', userId)
    .single();

  if (error) throw new Error('Documento não encontrado ou não pertence ao utilizador.');
  return data;
};

export const deleteDocument = async (docId: string, userId: string, token: string) => {
  const supabaseAuth = getSupabaseClient(token);
  const { error } = await supabaseAuth
    .from('documents')
    .delete()
    .eq('id', docId)
    .eq('user_id', userId);

  if (error) throw new Error('Não foi possível eliminar o documento.');
  return true;
};
