const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatDateBR = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

const RISK_META = {
  ULTRAPASSADO: {
    label: 'LIMITE DE FALTAS ULTRAPASSADO',
    accent: '#991B1B',
    bg: '#FEF2F2',
    border: '#FCA5A5',
  },
  CRITICO: {
    label: 'ALERTA CRÍTICO DE FREQUÊNCIA',
    accent: '#B91C1C',
    bg: '#FEF2F2',
    border: '#FCA5A5',
  },
  ATENCAO: {
    label: 'ATENÇÃO À FREQUÊNCIA',
    accent: '#B45309',
    bg: '#FFFBEB',
    border: '#FCD34D',
  },
  INFORMATIVO: {
    label: 'REGISTRO DE FALTA',
    accent: '#0369A1',
    bg: '#F0F9FF',
    border: '#7DD3FC',
  },
};

export const buildAbsenceEmail = ({
  studentName,
  turmaNome,
  ucCodigo,
  ucNome,
  dataAula,
  faltasDia,
  qtdAulasDia,
  faltasAcumuladas,
  limiteFaltas,
  pctLimiteUsado,
  pctPresencaPrevista,
  nivelRisco,
}) => {
  const meta = RISK_META[nivelRisco] || RISK_META.ATENCAO;
  const dataBR = formatDateBR(dataAula);
  const restantes = Math.max(0, limiteFaltas - faltasAcumuladas);
  const barWidth = Math.min(100, Math.max(0, pctLimiteUsado));
  const tipoFalta =
    faltasDia >= qtdAulasDia
      ? `falta integral (${faltasDia} aula${faltasDia > 1 ? 's' : ''})`
      : `${faltasDia} falta${faltasDia > 1 ? 's' : ''} parcial(is) de ${qtdAulasDia} aula(s)`;

  const subject = `[${meta.label}] ${ucCodigo} (${turmaNome}) — ${faltasAcumuladas}/${limiteFaltas} faltas`;

  const text = [
    `Olá, ${studentName}.`,
    '',
    `Informamos o registro de ${tipoFalta} em ${dataBR} na Unidade Curricular ${ucCodigo} — ${ucNome} (Turma ${turmaNome}).`,
    '',
    `Situação atual de frequência:`,
    `- Faltas acumuladas: ${faltasAcumuladas} de ${limiteFaltas} aulas permitidas (${pctLimiteUsado}% do limite de 25%)`,
    `- Margem restante: ${restantes} aula(s)`,
    `- Frequência prevista atual: ${pctPresencaPrevista.toFixed(1)}% (mínimo obrigatório: 75%)`,
    '',
    'Caso você tenha atestado médico ou justificativa formal, envie-o pelo formulário Envio de justificativa de ausência (https://forms.gle/1Uys3EZ2hQMdwehh7) e entregue-o a uma das inspetoras do SESI.',
    '',
    'Mensagem automática do Diário de Classe.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#F3F4F6;font-family:Segoe UI,Inter,Arial,sans-serif;color:#111827;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
    <div style="background:#18181B;padding:18px 24px;border-bottom:4px solid #E30613;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#D4D4D8;text-transform:uppercase;">
        Diário de Classe · Controle de Frequência
      </div>
      <div style="font-size:18px;font-weight:800;color:#FFFFFF;margin-top:4px;">
        ${escapeHtml(ucCodigo)} — ${escapeHtml(ucNome)}
      </div>
    </div>

    <div style="padding:24px;">
      <div style="display:inline-block;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.04em;background:${meta.bg};color:${meta.accent};border:1px solid ${meta.border};">
        ${escapeHtml(meta.label)}
      </div>

      <p style="font-size:14px;line-height:1.6;margin:16px 0 0;">
        Olá, <strong>${escapeHtml(studentName)}</strong>.
      </p>
      <p style="font-size:14px;line-height:1.6;margin:10px 0 18px;color:#374151;">
        Foi registrada <strong>${escapeHtml(tipoFalta)}</strong> na aula de <strong>${escapeHtml(dataBR)}</strong>
        da turma <strong>${escapeHtml(turmaNome)}</strong> na Unidade Curricular <strong>${escapeHtml(ucCodigo)}</strong>.
      </p>

      <div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:16px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#6B7280;letter-spacing:0.05em;">
          Placar de Faltas na UC
        </div>
        <div style="font-size:26px;font-weight:900;color:${meta.accent};margin:6px 0 4px;">
          ${faltasAcumuladas} <span style="font-size:15px;font-weight:600;color:#4B5563;">de ${limiteFaltas} aulas permitidas (${pctLimiteUsado}%)</span>
        </div>
        <div style="width:100%;height:10px;background:#E5E7EB;border-radius:999px;overflow:hidden;margin:10px 0;">
          <div style="width:${barWidth}%;height:100%;background:${meta.accent};"></div>
        </div>
        <table style="width:100%;font-size:12px;color:#374151;margin-top:8px;">
          <tr>
            <td><strong>Margem restante:</strong> ${restantes} aula(s)</td>
            <td style="text-align:right;"><strong>Freq. prevista:</strong> ${pctPresencaPrevista.toFixed(1)}% (mín. 75%)</td>
          </tr>
        </table>
      </div>

      <p style="font-size:12px;line-height:1.6;color:#6B7280;margin:18px 0 0;">
        Caso você tenha <strong>atestado médico</strong> ou justificativa formal, envie-o pelo formulário
        <a href="https://forms.gle/1Uys3EZ2hQMdwehh7" target="_blank" rel="noopener noreferrer" style="color:#E30613;font-weight:700;text-decoration:underline;">Envio de justificativa de ausência</a>
        e entregue-o a uma das inspetoras do SESI.
      </p>
    </div>

    <div style="background:#F9FAFB;padding:14px 24px;border-top:1px solid #E5E7EB;font-size:11px;color:#9CA3AF;">
      Mensagem automática enviada pelo sistema de Controle de Frequência · Turma ${escapeHtml(turmaNome)}.
    </div>
  </div>
</body>
</html>`;

  return { subject, html, text };
};
