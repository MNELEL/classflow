import { createClientFromRequest } from 'npm:@base44/sdk@0.8.43';

// Single server-side bridge for the app's credit-spending Core integrations.
// The browser never calls InvokeLLM / TranscribeAudio / ExtractDataFromUploadedFile
// / SendEmail directly: every such call lands here, where a signed-in app user is
// required. Only the public contact form is allowed without a session, and it can
// reach a single fixed recipient and is rate limited.

const CONTACT_RECIPIENT = 'nm0527603669@gmail.com';
const MAX_PROMPT = 120000;
const MAX_BODY = 100000;

// Best-effort in-memory limiter for the anonymous contact form.
const contactHits = new Map();

function contactRateLimited(key) {
  const now = Date.now();
  const recent = (contactHits.get(key) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= 3) return true;
  recent.push(now);
  contactHits.set(key, recent);
  return false;
}

function sanitize(value, max) {
  return String(value ?? '').replace(/[\x00-\x1F\x7F]/g, ' ').slice(0, max).trim();
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const op = body.op;

    // ── Public contact form: fixed recipient, sanitized, rate limited ──
    if (op === 'contact_owner') {
      const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
      if (contactRateLimited(ip)) {
        return Response.json({ error: 'נשלחו יותר מדי הודעות. נא לנסות מאוחר יותר.' }, { status: 429 });
      }
      const message = sanitize(body.message, 2000);
      if (!message) return Response.json({ error: 'נדרשת הודעה' }, { status: 400 });
      const name = sanitize(body.name, 100);
      const email = sanitize(body.email, 100);
      const result = await base44.asServiceRole.integrations.Core.SendEmail({
        to: CONTACT_RECIPIENT,
        subject: `הודעה חדשה מ-${name || 'אנונימי'}`,
        body: `שם: ${name}\nאימייל: ${email}\n\n${message}`,
        category: 'transactional',
      });
      return Response.json({ result });
    }

    // ── Everything else needs a signed-in app user ──
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (op === 'llm') {
      const prompt = typeof body.prompt === 'string' ? body.prompt : '';
      if (!prompt.trim()) return Response.json({ error: 'Missing prompt' }, { status: 400 });
      const payload = {
        prompt: prompt.slice(0, MAX_PROMPT),
        add_context_from_internet: body.add_context_from_internet === true,
      };
      if (body.response_json_schema) payload.response_json_schema = body.response_json_schema;
      if (body.file_urls) payload.file_urls = body.file_urls;
      if (body.model) payload.model = body.model;
      const result = await base44.asServiceRole.integrations.Core.InvokeLLM(payload);
      return Response.json({ result });
    }

    if (op === 'transcribe') {
      const audio_url = typeof body.audio_url === 'string' ? body.audio_url : '';
      if (!audio_url) return Response.json({ error: 'Missing audio_url' }, { status: 400 });
      const result = await base44.asServiceRole.integrations.Core.TranscribeAudio({ audio_url });
      return Response.json({ result });
    }

    if (op === 'extract') {
      const file_url = typeof body.file_url === 'string' ? body.file_url : '';
      const json_schema = body.json_schema;
      if (!file_url || !json_schema) {
        return Response.json({ error: 'Missing file_url or json_schema' }, { status: 400 });
      }
      const result = await base44.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({
        file_url,
        json_schema,
      });
      return Response.json({ result });
    }

    if (op === 'email') {
      const to = typeof body.to === 'string' ? body.to.trim() : '';
      if (!isEmail(to)) return Response.json({ error: 'Invalid recipient' }, { status: 400 });
      const payload = {
        to,
        category: body.category === 'marketing' ? 'marketing' : 'transactional',
      };
      if (typeof body.subject === 'string') payload.subject = body.subject.slice(0, 300);
      if (typeof body.body === 'string') payload.body = body.body.slice(0, MAX_BODY);
      if (typeof body.html === 'string') payload.html = body.html.slice(0, MAX_BODY);
      if (typeof body.text === 'string') payload.text = body.text.slice(0, MAX_PROMPT);
      if (typeof body.from_name === 'string') payload.from_name = body.from_name.slice(0, 100);
      if (typeof body.template_id === 'string') payload.template_id = body.template_id;
      if (typeof body.template_name === 'string') payload.template_name = body.template_name;
      if (body.variables && typeof body.variables === 'object') payload.variables = body.variables;
      if (Array.isArray(body.attachments)) payload.attachments = body.attachments.slice(0, 5);
      const result = await base44.asServiceRole.integrations.Core.SendEmail(payload);
      return Response.json({ result });
    }

    return Response.json({ error: 'Unknown operation' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}