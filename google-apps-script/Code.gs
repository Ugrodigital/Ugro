/**
 * Ugro Digital — Google Sheets CRM, Branded PDF Scorecard Engine & Daily Mailer
 * Setup:
 * 1. Create a Google Sheet with tabs: Leads, Watchdog, SocialBriefs, Competitors, Audits
 * 2. Extensions -> Apps Script -> paste this file
 * 3. Project Settings -> Script Properties:
 *    - SHARED_SECRET: (same secret as Cloudflare Worker & GitHub Actions)
 *    - LEAD_INBOX: ugro.teams7@gmail.com
 *    - BREVO_API_KEY: (optional fallback once free Gmail quota > 70/day)
 * 4. Deploy -> New deployment -> Web app (Execute as: Me, Access: Anyone)
 */

const WHATSAPP_BASE = "https://wa.me/14376004300?text=";

function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  const body = JSON.parse(e.postData.contents || "{}");
  const expectedSecret = props.getProperty("SHARED_SECRET");
  if (expectedSecret && body.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" })).setMimeType(ContentService.MimeType.JSON);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const leadInbox = props.getProperty("LEAD_INBOX") || "ugro.teams7@gmail.com";

  if (body.action === "new_prequal_lead") {
    const sh = getOrCreateSheet(ss, "Leads", ["Timestamp", "Name", "Email", "Business", "Website", "Services", "Region", "Budget", "Timeline", "Bottleneck", "ToolContext"]);
    const l = body.lead || {};
    sh.appendRow([new Date(), l.Full_Name, l.Work_Email, l.Business_Name, l.Website_URL, l.Services_Needed, l.Target_Region, l.Monthly_Budget, l.Timeline, l.Primary_Bottleneck, l.Free_Tool_Context]);
    sendSafeEmail(
      leadInbox,
      `[Ugro.us Pre-Qual Lead] ${l.Business_Name} (${l.Monthly_Budget})`,
      `New pre-qualified lead from ugro.us:\n\nName: ${l.Full_Name}\nEmail: ${l.Work_Email}\nBusiness: ${l.Business_Name}\nWebsite: ${l.Website_URL}\nServices: ${l.Services_Needed}\nRegion: ${l.Target_Region}\nBudget: ${l.Monthly_Budget}\nTimeline: ${l.Timeline}\nBottleneck: ${l.Primary_Bottleneck}\nTool Context: ${l.Free_Tool_Context}`
    );
  }

  if (body.action === "log_audit_and_send_pdf") {
    const a = body.audit || {};
    const sh = getOrCreateSheet(ss, "Audits", ["Timestamp", "URL", "Email", "Mobile", "SEO", "GEO", "HasLLMsTxt"]);
    sh.appendRow([new Date(), a.url, body.email, a.performance, a.seo, a.geoScore, a.hasLlmsTxt]);
    if (body.email) {
      const pdfBlob = buildAuditPdf(a);
      const waLink = WHATSAPP_BASE + encodeURIComponent(`Hi Ugro Digital! Fix the 3 issues on my audit for ${a.url} (Mobile: ${a.performance}, GEO: ${a.geoScore}).`);
      sendSafeEmail(
        body.email,
        `Your AI-Search & Website Pulse Scorecard — ${a.url}`,
        `Hi there,\n\nAttached is your Ugro Digital Pulse Scorecard for ${a.url}.\n\nMobile Speed: ${a.performance}/100\nTechnical SEO: ${a.seo}/100\nAI-Search (GEO): ${a.geoScore}/100\n\nTop 3 Fixes:\n- ${(a.fixes || []).join("\n- ")}\n\nWant our team to fix all 3 issues for you?\nDirect WhatsApp Desk: ${waLink}\n\n— Ugro Digital (ugro.us)`,
        [pdfBlob]
      );
    }
  }

  if (body.action === "register_watchdog") {
    const sh = getOrCreateSheet(ss, "Watchdog", ["Timestamp", "Domain", "Email", "LastStatus", "LastChecked"]);
    sh.appendRow([new Date(), body.domain, body.email, "PENDING", ""]);
  }

  if (body.action === "register_social_digest") {
    const sh = getOrCreateSheet(ss, "SocialBriefs", ["Timestamp", "Niche", "Buyer", "Tone", "Email"]);
    sh.appendRow([new Date(), body.niche, body.buyer, body.tone, body.email]);
  }

  if (body.action === "register_competitor") {
    const sh = getOrCreateSheet(ss, "Competitors", ["Timestamp", "OwnSite", "CompetitorsJSON", "Email"]);
    sh.appendRow([new Date(), body.own, JSON.stringify(body.competitors || []), body.email]);
  }

  if (body.action === "watchdog_alert") {
    const waLink = WHATSAPP_BASE + encodeURIComponent(`URGENT: My site ${body.domain} triggered a Watchdog alert (${body.reason}). Please help restore it.`);
    sendSafeEmail(
      body.email,
      `URGENT Alert from Ugro Digital: ${body.domain} issue detected`,
      `Your website ${body.domain} just failed our automated health check.\n\nDetected Issue: ${body.reason}\n\nNeed immediate recovery help?\nChat directly with Ugro Digital Engineering: ${waLink}`
    );
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

// Exposes active monitoring lists to GitHub Actions (GET with ?secret=...)
function doGet(e) {
  const props = PropertiesService.getScriptProperties();
  const expectedSecret = props.getProperty("SHARED_SECRET");
  if (expectedSecret && e.parameter.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" })).setMimeType(ContentService.MimeType.JSON);
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const readRows = (name) => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return [];
    const values = sh.getDataRange().getValues();
    const headers = values[0];
    return values.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
  };
  return ContentService.createTextOutput(JSON.stringify({
    watchdog: readRows("Watchdog"),
    competitors: readRows("Competitors"),
    socialBriefs: readRows("SocialBriefs")
  })).setMimeType(ContentService.MimeType.JSON);
}

// Generates a clean branded PDF scorecard using Google Docs -> PDF conversion
function buildAuditPdf(audit) {
  const doc = DocumentApp.create(`Ugro_Pulse_Scorecard_${Date.now()}`);
  const body = doc.getBody();
  body.appendParagraph("UGRO DIGITAL — AI-SEARCH & WEBSITE PULSE SCORECARD").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(`Target URL: ${audit.url}`);
  body.appendParagraph(`Mobile Speed: ${audit.performance}/100  |  Technical SEO: ${audit.seo}/100  |  AI-Search (GEO): ${audit.geoScore}/100`);
  body.appendParagraph("Top 3 Priority Fixes").setHeading(DocumentApp.ParagraphHeading.HEADING2);
  (audit.fixes || []).forEach((fix, idx) => body.appendListItem(`${idx + 1}. ${fix}`));
  body.appendParagraph("\nReady for Ugro Digital to implement these fixes? Complete your brief at https://ugro.us/#prequal");
  doc.saveAndClose();
  const pdf = DriveApp.getFileById(doc.getId()).getAs(MimeType.PDF).setName("Ugro-Digital-Pulse-Scorecard.pdf");
  DriveApp.getFileById(doc.getId()).setTrashed(true);
  return pdf;
}

// Guardrail: checks Gmail 100/day cap and falls back to Brevo API automatically
function sendSafeEmail(to, subject, textBody, attachments) {
  const remaining = MailApp.getRemainingDailyQuota();
  if (remaining > 25) {
    const opts = attachments ? { attachments } : {};
    MailApp.sendEmail(to, subject, textBody, opts);
    return;
  }
  const brevoKey = PropertiesService.getScriptProperties().getProperty("BREVO_API_KEY");
  const senderEmail = PropertiesService.getScriptProperties().getProperty("LEAD_INBOX") || "ugro.teams7@gmail.com";
  if (brevoKey) {
    UrlFetchApp.fetch("https://api.brevo.com/v3/smtp/email", {
      method: "post",
      contentType: "application/json",
      headers: { "api-key": brevoKey },
      payload: JSON.stringify({
        sender: { name: "Ugro Digital", email: senderEmail },
        to: [{ email: to }],
        subject: subject,
        textContent: textBody
      })
    });
  }
}

function getOrCreateSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
  }
  return sh;
}
