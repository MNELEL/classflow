import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

//Create a client with authentication required
export const base44 = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  requiresAuth: false,
  appBaseUrl
});

// ── Server-side AI / email bridge ──
// Core integrations that spend the app's credits (InvokeLLM, TranscribeAudio,
// ExtractDataFromUploadedFile, SendEmail) are never called from the browser:
// they run inside the `aiOps` backend function, which requires a signed-in
// app user. File uploads stay client-side (base44.integrations.Core.UploadFile).
async function runAiOp(payload) {
  const res = await base44.functions.invoke('aiOps', payload);
  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.error);
  return data?.result;
}

base44.ai = {
  invokeLLM: (payload) => runAiOp({ op: 'llm', ...payload }),
  transcribe: (payload) => runAiOp({ op: 'transcribe', ...payload }),
  extract: (payload) => runAiOp({ op: 'extract', ...payload }),
  sendEmail: (payload) => runAiOp({ op: 'email', ...payload }),
  contactOwner: (payload) => runAiOp({ op: 'contact_owner', ...payload }),
};