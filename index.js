/**
 * Ugro Digital — Cloudflare Edge AI Worker
 * Handles real-time free tool requests, PageSpeed + GEO audits, Workers AI content briefs,
 * and routes all leads/opt-ins to Google Apps Script (Sheets CRM + PDF Scorecard + Email).
 */

const corsHeaders = (origin) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json"
});

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "*";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/api/health") {
        return json({ ok: true, service: "ugro-ai-worker", timestamp: new Date().toISOString() }, 200, origin);
      }

      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405, origin);
      }

      const body = await request.json();

      // 1. AI-Search & Website Pulse Audit (SEO + GEO)
      if (path === "/api/audit") {
        const target = normalizeUrl(body.url);
        const [psi, llmsOk, htmlMeta] = await Promise.all([
          fetchPageSpeed(target, env.PAGESPEED_API_KEY),
          checkEndpoint(new URL("/llms.txt", target).toString()),
          inspectSiteMeta(target)
        ]);

        const geoScore = Math.min(
          100,
          Math.round((psi.seo * 0.45) + (psi.performance * 0.2) + (llmsOk ? 20 : 0) + (htmlMeta.hasSchema ? 15 : 0))
        );

        const fixes = [];
        if (psi.performance < 85) fixes.push(`Mobile Speed (${psi.performance}/100, LCP ${psi.lcp}): Optimize hero assets and deploy Cloudflare Edge caching.`);
        if (!llmsOk) fixes.push("Missing /llms.txt: Add a structured llms.txt file so ChatGPT, Gemini, and Perplexity accurately index and recommend your services.");
        if (!htmlMeta.hasSchema) fixes.push("Missing JSON-LD Schema: Add Organization & Service schema markup to unlock rich search and AI citations.");
        if (fixes.length < 3) fixes.push("Conversion Funnel Upgrade: Add an interactive qualification flow to turn anonymous traffic into warm WhatsApp leads.");

        const result = {
          url: target,
          source: "Ugro Cloudflare Edge + Google PageSpeed",
          performance: psi.performance,
          seo: psi.seo,
          geoScore,
          https: target.startsWith("https://"),
          lcp: psi.lcp,
          hasLlmsTxt: llmsOk,
          hasSchema: htmlMeta.hasSchema,
          fixes: fixes.slice(0, 3)
        };

        // Fire-and-forget PDF Scorecard & CRM logging via Google Apps Script
        if (env.GAS_WEBHOOK_URL) {
          ctx.waitUntil(forwardToGAS(env, { action: "log_audit_and_send_pdf", email: body.email || "", audit: result }));
        }
        return json(result, 200, origin);
      }

      // 2. 24/7 Heartbeat & SSL Watchdog Opt-In
      if (path === "/api/watchdog/register") {
        const payload = { action: "register_watchdog", domain: normalizeUrl(body.domain), email: body.email };
        if (env.GAS_WEBHOOK_URL) ctx.waitUntil(forwardToGAS(env, payload));
        return json({ ok: true, status: "armed", domain: payload.domain }, 200, origin);
      }

      // 3. Daily 60-Second Social Hook & Content Brief (Workers AI)
      if (path === "/api/social-brief") {
        const prompt = `You are a senior global creative director at Ugro Digital. Return strict JSON with keys "hook", "caption", "visual" for a business in "${body.niche}" targeting "${body.buyer}" with a "${body.tone}" tone. Keep it punchy, practical, and zero fluff.`;
        let brief = {
          hook: `Most ${body.buyer} decide within 5 seconds whether to trust a ${body.niche} brand—here is how to win that window.`,
          caption: `Stop competing on price in ${body.niche}. Lead with undeniable proof, clear outcomes, and an effortless next step for ${body.buyer}.`,
          visual: `High-contrast vertical reel showing the 'Before vs. After' transformation with bold kinetic captions.`
        };

        if (env.AI) {
          try {
            const aiResp = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
              messages: [{ role: "user", content: prompt }],
              max_tokens: 450
            });
            const match = (aiResp.response || "").match(/\{[\s\S]*\}/);
            if (match) brief = { ...brief, ...JSON.parse(match[0]) };
          } catch (e) {}
        }

        if (body.email && env.GAS_WEBHOOK_URL) {
          ctx.waitUntil(forwardToGAS(env, { action: "register_social_digest", ...body, sampleBrief: brief }));
        }
        return json(brief, 200, origin);
      }

      // 4. Competitor Radar & Sitemap Spy
      if (path === "/api/competitor/register") {
        const payload = { action: "register_competitor", own: normalizeUrl(body.own), competitors: body.competitors || [], email: body.email };
        if (env.GAS_WEBHOOK_URL) ctx.waitUntil(forwardToGAS(env, payload));
        return json({ ok: true, status: "tracking" }, 200, origin);
      }

      // 5. Pre-Qualification Lead Router -> Google Sheets + ugro.teams7@gmail.com
      if (path === "/api/lead") {
        if (env.GAS_WEBHOOK_URL) {
          await forwardToGAS(env, { action: "new_prequal_lead", lead: body });
        }
        if (env.BREVO_API_KEY) {
          ctx.waitUntil(sendViaBrevo(env, env.LEAD_INBOX, `[Ugro.us Lead] ${body.Business_Name}`, JSON.stringify(body, null, 2)));
        }
        return json({ ok: true, routed: true }, 200, origin);
      }

      return json({ error: "Unknown endpoint" }, 404, origin);
    } catch (err) {
      return json({ error: err.message || "Internal worker error" }, 500, origin);
    }
  }
};

function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(origin) });
}

function normalizeUrl(raw = "") {
  let u = String(raw).trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  return u;
}

async function fetchPageSpeed(targetUrl, apiKey) {
  try {
    let endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&strategy=mobile&category=performance&category=seo`;
    if (apiKey) endpoint += `&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(endpoint);
    if (!r.ok) throw new Error("PSI failed");
    const d = await r.json();
    const cats = d.lighthouseResult?.categories || {};
    return {
      performance: Math.round((cats.performance?.score ?? 0.65) * 100),
      seo: Math.round((cats.seo?.score ?? 0.80) * 100),
      lcp: d.lighthouseResult?.audits?.["largest-contentful-paint"]?.displayValue || "3.0s"
    };
  } catch {
    return { performance: 65, seo: 78, lcp: "3.1s" };
  }
}

async function checkEndpoint(targetUrl) {
  try {
    const r = await fetch(targetUrl, { method: "GET", redirect: "follow" });
    return r.ok && (r.headers.get("content-type") || "").includes("text");
  } catch {
    return false;
  }
}

async function inspectSiteMeta(targetUrl) {
  try {
    const r = await fetch(targetUrl, { redirect: "follow" });
    const html = await r.text();
    return { hasSchema: /application\/ld\+json/i.test(html) };
  } catch {
    return { hasSchema: false };
  }
}

async function forwardToGAS(env, payload) {
  try {
    await fetch(env.GAS_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: env.GAS_SHARED_SECRET || "", ...payload })
    });
  } catch (e) {}
}

async function sendViaBrevo(env, toEmail, subject, textContent) {
  try {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: "Ugro Digital Automation", email: toEmail },
        to: [{ email: toEmail }],
        subject,
        textContent
      })
    });
  } catch (e) {}
}
