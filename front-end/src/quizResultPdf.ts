export type QuizResultPdfData = {
  quizTitle: string;
  category: string;
  playerName: string;
  score: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  experienceGained: number;
  completedAt: Date;
  reviews: { question: string; selectedAnswer: string | null; correctAnswer: string; correct: boolean; explanation: string }[];
};

const cp1252 = new Map<number, number>([
  [0x20ac,0x80],[0x201a,0x82],[0x192,0x83],[0x201e,0x84],[0x2026,0x85],[0x2020,0x86],[0x2021,0x87],
  [0x2c6,0x88],[0x2030,0x89],[0x160,0x8a],[0x2039,0x8b],[0x152,0x8c],[0x17d,0x8e],[0x2018,0x91],
  [0x2019,0x92],[0x201c,0x93],[0x201d,0x94],[0x2022,0x95],[0x2013,0x96],[0x2014,0x97],[0x2dc,0x98],
  [0x2122,0x99],[0x161,0x9a],[0x203a,0x9b],[0x153,0x9c],[0x17e,0x9e],[0x178,0x9f],
]);

function textHex(text: string) {
  return Array.from(text, character => {
    const point = character.codePointAt(0) ?? 63;
    const byte = point <= 0xff ? point : cp1252.get(point) ?? 63;
    return byte.toString(16).padStart(2, '0');
  }).join('').toUpperCase();
}

function wrap(text: string, limit = 88) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!word) continue;
    const parts = word.length > limit ? word.match(new RegExp(`.{1,${limit}}`, 'g')) ?? [word] : [word];
    for (const part of parts) {
      if (line && line.length + part.length + 1 > limit) { lines.push(line); line = part; }
      else line = line ? `${line} ${part}` : part;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes ? `${minutes} min ${remainder} s` : `${remainder} s`;
}

export function buildQuizResultPdf(data: QuizResultPdfData): Blob {
  const pages: string[][] = [];
  let commands: string[] = [];
  let y = 0;
  const newPage = (first: boolean) => {
    commands = ['q 1 1 1 rg 0 0 595 842 re f Q'];
    if (first) {
      commands.push('q 0.035 0.09 0.16 rg 0 690 595 152 re f Q');
      commands.push(`q 1 1 1 rg BT /F2 22 Tf 48 796 Td <${textHex('Relatório de resultado')}> Tj ET Q`);
      commands.push(`q 0.90 0.94 0.96 rg BT /F1 12 Tf 48 766 Td <${textHex(data.quizTitle)}> Tj ET Q`);
      commands.push(`q 0.75 0.82 0.88 rg BT /F1 9 Tf 48 746 Td <${textHex(`${data.category} · ${data.playerName} · ${data.completedAt.toLocaleString('pt-BR')}`)}> Tj ET Q`);
      const accuracy = Math.round(data.score / Math.max(1, data.totalQuestions) * 100);
      const metrics = [[48, `${data.score}/${data.totalQuestions}`, 'ACERTOS'], [220, `${accuracy}%`, 'PRECISÃO'], [392, formatDuration(data.timeSpentSeconds), 'TEMPO']];
      for (const [x, value, label] of metrics) {
        commands.push(`q 0.94 0.97 0.96 rg ${x} 624 155 48 re f Q`);
        commands.push(`BT /F2 16 Tf ${Number(x) + 12} 651 Td <${textHex(String(value))}> Tj ET`);
        commands.push(`BT /F1 8 Tf ${Number(x) + 12} 635 Td <${textHex(String(label))}> Tj ET`);
      }
      if (data.experienceGained > 0) commands.push(`BT /F1 9 Tf 48 602 Td <${textHex(`Experiência recebida: +${data.experienceGained} XP`)}> Tj ET`);
      y = 570;
    } else {
      commands.push('q 0.035 0.09 0.16 rg 0 794 595 48 re f Q');
      commands.push(`BT /F1 10 Tf 48 814 Td <${textHex(`${data.quizTitle} · Revisão das respostas`)}> Tj ET`);
      y = 766;
    }
    pages.push(commands);
  };
  const ensureSpace = (height: number) => { if (y - height < 48) newPage(false); };
  const writeLine = (text: string, size = 10, font = 'F1', color = '0.12 0.16 0.22') => {
    ensureSpace(size + 6);
    commands.push(`q ${color} rg BT /${font} ${size} Tf 48 ${y} Td <${textHex(text)}> Tj ET Q`);
    y -= size + 6;
  };

  newPage(true);
  writeLine('RESPOSTAS E COMENTÁRIOS', 12, 'F2', '0.05 0.45 0.28');
  data.reviews.forEach((review, index) => {
    ensureSpace(52);
    y -= 7;
    writeLine(`Questão ${index + 1} · ${review.correct ? 'Correta' : 'Para revisar'}`, 10, 'F2', review.correct ? '0.05 0.45 0.28' : '0.72 0.20 0.20');
    wrap(review.question).forEach(line => writeLine(line, 10, 'F2'));
    wrap(`Sua resposta: ${review.selectedAnswer ?? 'Tempo esgotado, sem resposta'}`).forEach(line => writeLine(line));
    wrap(`Resposta correta: ${review.correctAnswer}`).forEach(line => writeLine(line));
    if (review.explanation) wrap(`Explicação: ${review.explanation}`, 94).forEach(line => writeLine(line, 9, 'F1', '0.32 0.37 0.43'));
    y -= 6;
  });

  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const pageRefs: string[] = [];
  pages.forEach((page, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    pageRefs.push(`${pageId} 0 R`);
    const stream = page.join('\n');
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pages.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = new TextEncoder().encode(pdf).length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}
