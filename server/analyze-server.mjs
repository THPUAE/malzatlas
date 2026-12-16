// Optionaler Analyse-Server für die Malzatlas-Webapp (Node 20+).
// Hält den API-Schlüssel ausschließlich serverseitig. Start:
//   cd server && npm install && ANTHROPIC_API_KEY=... ALLOWED_ORIGIN=https://deine-app.example node analyze-server.mjs
// In der App unter Profil › „KI-Unterstützung (Claude)“ die URL eintragen, z. B. https://dein-server.example/api/analyse
// Für die GitHub-Pages-Version: ALLOWED_ORIGIN=https://thpuae.github.io
// Kosten: Jede Analyse ist ein kostenpflichtiger Aufruf der Claude API über dein Anthropic-Konto.
import http from 'node:http';
import Anthropic from '@anthropic-ai/sdk';

const PORT = Number(process.env.PORT || 8787);
const ORIGIN = process.env.ALLOWED_ORIGIN || '';
const client = new Anthropic(); // liest ANTHROPIC_API_KEY aus der Umgebung
const MAX_BODY = 12 * 1024 * 1024;

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': ORIGIN || 'null', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'Origin' });
  res.end(JSON.stringify(body));
}

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method !== 'POST' || !req.url?.startsWith('/api/analyse')) return send(res, 404, { error: 'not found' });
  if (ORIGIN && req.headers.origin !== ORIGIN) return send(res, 403, { error: 'origin' });
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > MAX_BODY) return send(res, 413, { error: 'zu groß' }); chunks.push(c); }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(res, 400, { error: 'json' }); }
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, 2)
    .map((u) => String(u).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/)).filter(Boolean);
  if (!images.length || typeof body.prompt !== 'string') return send(res, 400, { error: 'bilder fehlen' });
  try {
    const msg = await client.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: [
        ...images.map((m) => ({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } })),
        { type: 'text', text: body.prompt.slice(0, 8000) },
      ] }],
    });
    if (msg.stop_reason === 'refusal') return send(res, 422, { error: 'abgelehnt' });
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return send(res, 200, JSON.parse(json));
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: 'rate limit' });
    if (e instanceof Anthropic.APIError) return send(res, 502, { error: `API ${e.status}` });
    return send(res, 500, { error: 'Antwort nicht lesbar' });
  }
}).listen(PORT, () => console.log(`Malzatlas-Analyse auf Port ${PORT}`));
