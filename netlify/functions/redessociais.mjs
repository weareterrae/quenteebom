// quenteebom.com/redessociais: relatório semanal das redes, com palavra-passe.
// Este repositório é público. Os números vivem no Netlify Blobs (loja «redes-sociais», chave «index.html»)
// e a palavra-passe nas variáveis REDES_PASSWORD e REDES_SEGREDO. Nada disso pode entrar aqui.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { getStore } from "./_shared/blobs.mjs";

const DIAS = 30;
const CAB = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
const igual = (a, b) => timingSafeEqual(createHash("sha256").update(String(a)).digest(), createHash("sha256").update(String(b)).digest());
const normal = (s) => String(s ?? "").trim().toLowerCase();
// A assinatura leva a palavra-passe: mudá-la fecha todas as sessões abertas.
const assinar = (fim) => createHmac("sha256", process.env.REDES_SEGREDO + "|" + normal(process.env.REDES_PASSWORD)).update(String(fim)).digest("hex");
const temSessao = (req) => {
  const [fim, sig] = (/(?:^|;\s*)qb_redes=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1] ?? "").split(".");
  return /^\d+$/.test(fim) && Number(fim) > Date.now() && !!sig && igual(sig, assinar(fim));
};

const entrada = (erro) => `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Redes sociais</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;align-content:center;background:#5B2A4A;color:#FBF6EE;font:16px/1.5 "Segoe UI",Arial,sans-serif;padding:32px}form{width:100%;max-width:400px;margin:0 auto}
h1{font:bold 32px/1.15 Rockwell,Georgia,serif;margin:0 0 28px}label{display:block;font-weight:600;margin:0 0 6px}input{width:100%;font:inherit;font-size:18px;padding:12px;border:2px solid #FBF6EE;background:#FBF6EE;color:#2B1624;border-radius:4px}
button{width:100%;margin-top:14px;padding:13px;font:inherit;font-weight:700;border:0;border-radius:4px;background:#F6C440;color:#2B1624;cursor:pointer}input:focus-visible,button:focus-visible{outline:3px solid #F6C440;outline-offset:3px}p{margin:12px 0 0;color:#F6C440;font-weight:600}
</style></head><body><form method="post" action="/redessociais"><h1>As nossas redes, semana a semana</h1><label for="p">Palavra-passe</label><input id="p" name="p" type="password" autocomplete="current-password" autocapitalize="none" required autofocus><button>Entrar</button>${erro ? `<p role="alert">${erro}</p>` : ""}</form></body></html>`;
const pagina = (html, status = 200, extra = {}) => new Response(html, { status, headers: { ...CAB, ...extra } });

export default async (req) => {
  if (!process.env.REDES_PASSWORD || !process.env.REDES_SEGREDO) return pagina(entrada("A página ainda não está configurada."), 503);
  if (req.method === "POST") {
    let p = "";
    try { p = (await req.formData()).get("p"); } catch { /* pedido sem formulário */ }
    if (!igual(normal(p), normal(process.env.REDES_PASSWORD))) return pagina(entrada("Palavra-passe errada. Tenta outra vez."), 401);
    const fim = Date.now() + DIAS * 86_400_000;
    return new Response(null, { status: 303, headers: { ...CAB, location: "/redessociais", "set-cookie": `qb_redes=${fim}.${assinar(fim)}; Path=/redessociais; Max-Age=${DIAS * 86_400}; HttpOnly; Secure; SameSite=Lax` } });
  }
  if (!temSessao(req)) return pagina(entrada(""));
  try {
    const html = await getStore({ name: "redes-sociais", consistency: "strong" }).get("index.html");
    if (html) return pagina(html);
  } catch (e) { console.error("redessociais: sem relatório", e?.message); }
  return pagina("<p>O relatório não está disponível neste momento.</p>", 503);
};

export const config = {
  path: ["/redessociais", "/redessociais/"],
  method: ["GET", "POST"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 20 },
};
