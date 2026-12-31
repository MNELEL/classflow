import { toast } from 'sonner';
import { loadBranding } from '@/lib/branding';
import { convertOklchColors } from '@/lib/colorUtils';
import { escapeHtml } from '@/lib/htmlEscape';
import { resolveTemplateDesign, fontStackFromDesign } from '@/lib/templateDesign';
import { getDocSettings, formatDateForDoc } from '@/lib/documentDesign';
import { formatAverage } from '@/lib/gradeCertificate';

// ── Certificate templates ──────────────────────────────────────────────────
// Each template supplies default title/body text and an accent color.
// The teacher can still override title/body per-certificate.
export const CERTIFICATE_TEMPLATES = {
  excellence: {
    label: 'תעודת הצטיינות',
    defaultTitle: 'תעודת הצטיינות',
    defaultBody: 'מוענקת בזאת תעודה זו להוקרה על הצטיינות, שקידה ומאמץ יוצא דופן',
    accent: '#7c3aed',
    accentLight: '#ede9fe',
    icon: '★',
  },
  participation: {
    label: 'תעודת השתתפות',
    defaultTitle: 'תעודת השתתפות',
    defaultBody: 'מוענקת בזאת תעודה זו להוקרה על השתתפות פעילה ומחויבות',
    accent: '#2563eb',
    accentLight: '#dbeafe',
    icon: '🎗',
  },
  topic_completion: {
    label: 'תעודת סיום נושא',
    defaultTitle: 'תעודת סיום נושא לימודי',
    defaultBody: 'מוענקת בזאת תעודה זו על השלמה מוצלחת של הנושא הנלמד',
    accent: '#059669',
    accentLight: '#d1fae5',
    icon: '🎓',
  },
  custom: {
    label: 'תעודה מותאמת אישית',
    defaultTitle: 'תעודת הוקרה',
    defaultBody: '',
    accent: '#b45309',
    accentLight: '#fef3c7',
    icon: '🏅',
  },
  // Rendered by buildGradeCertificateHtml: a portrait page with a table of
  // subject averages. The default title depends on the chosen term.
  grades: {
    label: 'תעודת ציונים',
    defaultTitle: 'תעודת ציונים',
    defaultBody: '',
    accent: '#1e40af',
    accentLight: '#dbeafe',
    icon: '📋',
  },
};

/**
 * Portrait A4 grade certificate. Expects cert.gradeSummary from
 * summarizeByStudent(): { subjects: [{ name, average }], overall }.
 */
function buildGradeCertificateHtml(cert) {
  const b = loadBranding();
  const docSettings = getDocSettings();
  const tpl = CERTIFICATE_TEMPLATES.grades;
  const accent = docSettings.accentColor || tpl.accent;
  const { subjects, overall } = cert.gradeSummary;
  const dateLine = formatDateForDoc(cert.date, docSettings.dateFormat).replace(/^תאריך:\s*/, '');
  const signedBy = cert.signed_by || b.teacher_name || '';
  // Rows shrink when there are many subjects so everything stays on one page.
  const rowHeight = Math.max(18, Math.min(42, Math.floor((cert.body_text ? 470 : 540) / subjects.length)));
  const rowFont = Math.min(18, Math.round(rowHeight * 0.55));

  const row = (name, value, style) => `
    <div style="display:flex; justify-content:space-between; align-items:center; height:${rowHeight}px; padding:0 24px; box-sizing:border-box; font-size:${rowFont}px; ${style}">
      <div>${escapeHtml(name)}</div>
      <div style="font-weight:700; direction:ltr;">${escapeHtml(value)}</div>
    </div>`;

  return `
    <div id="cert-root" style="font-family:'Heebo',Arial,sans-serif; direction:rtl; background:#fffdf8; width:794px; height:1123px; box-sizing:border-box; position:relative; padding:36px;">
      <div style="position:absolute; inset:16px; border:3px solid ${accent}; border-radius:16px;"></div>
      <div style="position:absolute; inset:26px; border:1px solid ${accent}55; border-radius:10px;"></div>
      <div style="position:relative; height:100%; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; text-align:center; padding:28px 40px;">
        ${docSettings.title ? `<div style="font-size:13px; color:${accent}; font-weight:700; margin-bottom:8px;">${escapeHtml(docSettings.title)}</div>` : ''}
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
          ${b.logo_url ? `<img src="${escapeHtml(b.logo_url)}" style="height:52px;width:52px;object-fit:contain;border-radius:10px;" />` : ''}
          ${b.school_name ? `<div style="font-size:15px; color:#6b7280; font-weight:600;">${escapeHtml(b.school_name)}</div>` : ''}
        </div>
        <div style="font-size:32px; font-weight:800; color:${accent};">${escapeHtml(cert.title || tpl.defaultTitle)}</div>
        <div style="width:120px; height:3px; background:${accent}; border-radius:2px; margin:12px 0 16px;"></div>
        <div style="font-size:34px; font-weight:800; color:#1e1b4b;">${escapeHtml(cert.student_name)}</div>
        ${cert.class_name ? `<div style="font-size:16px; color:#4b5563; margin-top:4px;">${escapeHtml(cert.class_name)}</div>` : ''}

        <div style="width:100%; margin-top:22px; border:1px solid ${accent}55; border-radius:10px; overflow:hidden; color:#1f2937; background:#ffffff;">
          ${row('מקצוע', 'ממוצע', `background:${accent}; color:#ffffff; font-weight:700;`)}
          ${subjects.map((s, i) => row(s.name, formatAverage(s.average), `border-top:1px solid #e5e7eb; background:${i % 2 ? '#f8fafc' : '#ffffff'};`)).join('')}
        </div>
        <div style="margin-top:20px; font-size:22px; font-weight:800; color:${accent};">
          ממוצע כללי: <span style="direction:ltr; display:inline-block;">${formatAverage(overall)}</span>
        </div>
        ${cert.body_text ? `<div style="margin-top:14px; font-size:15px; color:#374151; line-height:1.6; max-width:600px; white-space:pre-line;">${escapeHtml(cert.body_text)}</div>` : ''}

        <div style="flex:1;"></div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; width:100%;">
          ${[[signedBy, 'חתימת המחנך'], [dateLine, 'תאריך']].map(([value, label]) => `
            <div style="min-width:200px;">
              <div style="border-top:1.5px solid #9ca3af; padding-top:6px; font-size:14px; color:#374151; font-weight:600;">${escapeHtml(value) || '&nbsp;'}</div>
              <div style="font-size:11px; color:#9ca3af; margin-top:2px;">${label}</div>
            </div>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function buildCertificateHtml(cert) {
  const b = loadBranding();

  // A template-based certificate borrows its accent color and default
  // wording from an AI-analyzed CertificateTemplate record (cert.templateData),
  // instead of one of the four fixed built-in templates.
  const templateData = cert.templateData;
  const isTemplateBased = cert.template === 'template_based' && templateData;
  const design = isTemplateBased ? resolveTemplateDesign(templateData) : null;

  const tpl = isTemplateBased
    ? {
        label: templateData.name || 'תבנית מותאמת אישית',
        defaultTitle: templateData.detected_title || 'תעודת הוקרה',
        defaultBody: templateData.detected_body_text || '',
        accent: design.accent,
        accentLight: design.secondary,
        icon: design.iconSymbol,
      }
    : (CERTIFICATE_TEMPLATES[cert.template] || CERTIFICATE_TEMPLATES.custom);

  const doc = getDocSettings();
  const accent = doc.accentColor || tpl.accent;

  const title = escapeHtml(cert.title || tpl.defaultTitle);
  const bodyText = escapeHtml(cert.body_text || tpl.defaultBody);
  const studentName = escapeHtml(cert.student_name || '');
  const subject = escapeHtml(cert.subject || (cert.subjects || []).join('• ') || '');
  const signedBy = escapeHtml(cert.signed_by || b.teacher_name || '');
  const schoolName = escapeHtml(b.school_name || '');
  const docTitle = escapeHtml(doc.title || '');
  const dateLine = escapeHtml(formatDateForDoc(cert.date, doc.dateFormat).replace(/^תאריך:\s*/, ''));

  const logoHtml = b.logo_url
    ? `<img src="${escapeHtml(b.logo_url)}" style="height:56px;width:56px;object-fit:contain;border-radius:10px;" />`
    : '';

  const fontStack = fontStackFromDesign(design);
  const bg = design?.background || '#fffdf8';
  const fc = design?.frameColor || accent;

  let frameHtml;
  if (!design) {
    frameHtml = `<div style="position:absolute; inset:16px; border:3px solid ${accent}; border-radius:16px; pointer-events:none;"></div>
      <div style="position:absolute; inset:26px; border:1px solid ${accent}55; border-radius:10px; pointer-events:none;"></div>`;
  } else {
    switch (design.frameStyle) {
      case 'none': frameHtml = ''; break;
      case 'single': frameHtml = `<div style="position:absolute; inset:16px; border:2px solid ${fc}; border-radius:14px; pointer-events:none;"></div>`; break;
      case 'ornate':
        frameHtml = `<div style="position:absolute; inset:14px; border:3px double ${fc}; border-radius:16px; pointer-events:none;"></div>
          <div style="position:absolute; inset:24px; border:1px solid ${fc}66; border-radius:10px; pointer-events:none;"></div>
          <div style="position:absolute; top:10px; right:10px; font-size:18px; color:${fc};">✦</div>
          <div style="position:absolute; top:10px; left:10px; font-size:18px; color:${fc};">✦</div>
          <div style="position:absolute; bottom:10px; right:10px; font-size:18px; color:${fc};">✦</div>
          <div style="position:absolute; bottom:10px; left:10px; font-size:18px; color:${fc};">✦</div>`;
        break;
      case 'double':
      default:
        frameHtml = `<div style="position:absolute; inset:16px; border:3px solid ${fc}; border-radius:16px; pointer-events:none;"></div>
          <div style="position:absolute; inset:26px; border:1px solid ${fc}55; border-radius:10px; pointer-events:none;"></div>`;
    }
  }

  const watermarkHtml = design?.hasWatermark && design.watermarkText
    ? `<div style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; pointer-events:none; opacity:0.07; font-size:90px; font-weight:800; color:${fc}; transform:rotate(-18deg);">${escapeHtml(design.watermarkText)}</div>`
    : '';

  const titleAlignStyle = design?.titleAlign === 'right' ? 'align-self:flex-start;' : '';

  return `
    <div id="cert-root" style="
      font-family:${fontStack};
      direction:rtl;
      background:${bg};
      width:900px;
      height:640px;
      box-sizing:border-box;
      position:relative;
      padding:36px;
    ">
      ${watermarkHtml}
      ${frameHtml}

      <div style="position:relative; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:28px 56px;">

        ${docTitle ? `
          <div style="font-size:13px; color:${accent}; font-weight:700; letter-spacing:0.5px; margin-bottom:10px; opacity:0.85;">
            ${docTitle}
          </div>
        ` : ''}

        ${logoHtml || schoolName ? `
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:18px;">
            ${logoHtml}
            ${schoolName ? `<div style="font-size:15px; color:#6b7280; font-weight:600;">${schoolName}</div>` : ''}
          </div>
        ` : ''}

        <div style="font-size:40px; margin-bottom:6px;">${tpl.icon}</div>

        <div style="font-size:34px; font-weight:800; color:${accent}; margin-bottom:4px; ${titleAlignStyle}">
          ${title}
        </div>

        <div style="width:120px; height:3px; background:${accent}; border-radius:2px; margin:14px 0 22px;"></div>

        <div style="font-size:16px; color:#374151; margin-bottom:10px;">מוענקת בזאת ל</div>

        <div style="font-size:44px; font-weight:800; color:#1e1b4b; margin-bottom:20px; font-family:${fontStack};">
          ${studentName}
        </div>

        <div style="font-size:16px; color:#4b5563; line-height:1.8; max-width:620px; margin-bottom:8px;">
          ${bodyText}${subject ? `<br/><span style="color:${accent}; font-weight:700;">${subject}</span>` : ''}
        </div>

        <div style="flex:1;"></div>

        <div style="display:flex; justify-content:space-between; align-items:flex-end; width:100%; margin-top:24px;">
          <div style="text-align:center; min-width:160px;">
            <div style="border-top:1.5px solid #9ca3af; padding-top:6px; font-size:13px; color:#374151; font-weight:600;">
              ${signedBy || '&nbsp;'}
            </div>
            <div style="font-size:11px; color:#9ca3af; margin-top:2px;">חתימת המחנך/ת</div>
          </div>

          <div style="text-align:center; min-width:240px;">
            <div style="border-top:1.5px solid #9ca3af; padding-top:6px; font-size:14px; color:#374151; font-weight:600; direction:rtl;">
              ${dateLine}
            </div>
            <div style="font-size:11px; color:#9ca3af; margin-top:2px;">תאריך</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function renderCertificateToCanvas(cert) {
  const html = cert.template === 'grades' ? buildGradeCertificateHtml(cert) : buildCertificateHtml(cert);
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;z-index:-1;';
  container.innerHTML = html;
  if (cert.template === 'grades') {
    // html2canvas finds the text baseline with a 1x1 <img> it adds to this
    // document. Tailwind makes images block-level, which pushes the text down
    // and clips it in the narrow table rows, so keep that probe inline.
    const style = document.createElement('style');
    style.textContent = 'body > div > img[width="1"][height="1"] { display: inline !important; }';
    container.appendChild(style);
  }
  document.body.appendChild(container);

  try {
    const { default: html2canvas } = await import('html2canvas');
    const el = container.querySelector('#cert-root');
    const canvas = await html2canvas(el, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#fffdf8',
      width: el.scrollWidth,
      height: el.scrollHeight,
      onclone: (clonedDoc) => convertOklchColors(clonedDoc),
    });
    return canvas;
  } finally {
    document.body.removeChild(container);
  }
}

/** Grade certificates are portrait; every other kind is landscape. */
const orientationOf = (cert) => (cert.template === 'grades' ? 'portrait' : 'landscape');

/**
 * Exports a single certificate as a one-page A4 PDF.
 * cert: { student_name, template, title, body_text, subject, date, signed_by }
 */
export async function exportCertificatePDF(cert) {
  const { default: jsPDF } = await import('jspdf');
  const canvas = await renderCertificateToCanvas(cert);
  const imgData = canvas.toDataURL('image/png');

  const doc = new jsPDF({ orientation: orientationOf(cert), unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;
  const imgRatio = canvas.width / canvas.height;
  let drawW = usableW;
  let drawH = drawW / imgRatio;
  if (drawH > usableH) { drawH = usableH; drawW = drawH * imgRatio; }
  const offsetX = margin + (usableW - drawW) / 2;
  const offsetY = margin + (usableH - drawH) / 2;
  doc.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH);

  const safeName = (cert.student_name || 'תלמיד').replace(/[\\/:*?"<>|]/g, '');
  doc.save(`תעודה_${safeName}.pdf`);
  toast.success('התעודה הופקה בהצלחה!');
}

/**
 * Exports multiple certificates as a single multi-page PDF —
 * one certificate per A4 page, in the given order.
 */
export async function exportCertificateBatchPDF(certs, batchLabel = 'תעודות') {
  if (!certs?.length) {
    toast.error('לא נבחרו תלמידים להפקת תעודות');
    return;
  }

  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: orientationOf(certs[0]), unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;

  for (let i = 0; i < certs.length; i++) {
    const canvas = await renderCertificateToCanvas(certs[i]);
    const imgData = canvas.toDataURL('image/png');
    const imgRatio = canvas.width / canvas.height;
    let drawW = usableW;
    let drawH = drawW / imgRatio;
    if (drawH > usableH) { drawH = usableH; drawW = drawH * imgRatio; }
    const offsetX = margin + (usableW - drawW) / 2;
    const offsetY = margin + (usableH - drawH) / 2;

    if (i > 0) doc.addPage('a4', orientationOf(certs[i]));
    doc.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH);
  }

  const dateStr = new Date().toLocaleDateString('he-IL').replace(/\//g, '-');
  const safeLabel = batchLabel.replace(/[\\/:*?"<>|]/g, '');
  doc.save(`${safeLabel}_${dateStr}.pdf`);
  toast.success(`הופקו ${certs.length} תעודות בקובץ אחד!`);
}