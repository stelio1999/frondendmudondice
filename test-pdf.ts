import fs from 'fs';
import pdfParse from 'pdf-parse';
import PDFParser from 'pdf2json';
import path from 'path';

const testPDF = async () => {
  const pdfPath = process.argv[2];
  if (!pdfPath) {
    console.error('Forneça o caminho do PDF: npm run test-pdf caminho/para/arquivo.pdf');
    process.exit(1);
  }

  try {
    const dataBuffer = fs.readFileSync(pdfPath);

    try {
      const data = await pdfParse(dataBuffer);
    } catch (err: any) {
      console.error('pdf-parse falhou:', err.message);
    }

    const pdfParser = new PDFParser();

    pdfParser.on('pdfParser_dataError', (errData: any) => {
      console.error('pdf2json falhou:', errData.parserError);
    });

    pdfParser.on('pdfParser_dataReady', (pdfData: any) => {
      let fullText = '';
      if (pdfData && pdfData.Pages) {
        for (const page of pdfData.Pages) {
          if (page.Texts) {
            for (const text of page.Texts) {
              if (text.R && text.R.length > 0) {
                for (const line of text.R) {
                  if (line.T) {
                    fullText += decodeURIComponent(line.T) + ' ';
                  }
                }
              }
            }
            fullText += '\n';
          }
        }
      }
    });

    pdfParser.parseBuffer(dataBuffer);

  } catch (error: any) {
    console.error('Erro geral:', error.message);
  }
};

testPDF();
