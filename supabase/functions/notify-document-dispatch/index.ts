// @ts-nocheck — Supabase Edge Function (Deno runtime)
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { sent: false, error: "Method not allowed. Use POST." });
  }

  try {
    const smtpUser = Deno.env.get("SMTP_USER")?.trim() || "";
    const smtpPass = Deno.env.get("SMTP_PASS")?.trim() || "";
    const smtpFromEmail = Deno.env.get("SMTP_FROM_EMAIL")?.trim() || smtpUser;
    const senderName = Deno.env.get("SMTP_FROM_NAME")?.trim() || "DMREC Coordinator Desk";

    if (!smtpUser || !smtpPass) {
      return jsonResponse(500, {
        sent: false,
        error: "SMTP_USER or SMTP_PASS secret is not configured in Supabase Edge Function secrets.",
      });
    }

    const payload = await req.json();

    // Support both direct client invoke payload AND Supabase Database Webhook payload ({ record })
    let candidateId = String(payload?.candidateId || payload?.record?.candidate_id || "").trim();
    let candidateName = String(payload?.candidateName || "").trim();
    let candidateEmail = String(payload?.candidateEmail || "").trim().toLowerCase();
    let documentTitle = String(payload?.documentTitle || payload?.record?.name || "").trim();
    let purpose = String(payload?.purpose || "").trim();
    let currency = String(payload?.currency || "EUR").trim().toUpperCase();
    let numericAmount = Number(payload?.paymentAmount ?? 0);

    // If invoked via DB webhook on dossier_documents, extract workflow metadata from signature_data
    if (payload?.record?.signature_data && (!purpose || !numericAmount)) {
      try {
        const wf = JSON.parse(String(payload.record.signature_data));
        if (!purpose && typeof wf?.purpose === "string") purpose = wf.purpose.trim();
        if (!numericAmount && wf?.numericAmount) numericAmount = Number(wf.numericAmount);
        if (wf?.currency) currency = String(wf.currency).toUpperCase();
      } catch {
        // Ignore non-JSON signature_data
      }
    }

    // Look up candidate name/email from public.candidates if missing in payload
    if ((!candidateEmail || !candidateName) && candidateId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceRoleKey) {
        const adminClient = createClient(supabaseUrl, serviceRoleKey);
        const { data: candidateRow } = await adminClient
          .from("candidates")
          .select("full_name, email")
          .eq("id", candidateId)
          .maybeSingle();
        if (candidateRow) {
          if (!candidateName && candidateRow.full_name) candidateName = String(candidateRow.full_name).trim();
          if (!candidateEmail && candidateRow.email) candidateEmail = String(candidateRow.email).trim().toLowerCase();
        }
      }
    }

    if (!candidateEmail || !candidateEmail.includes("@")) {
      return jsonResponse(400, { sent: false, error: "Valid candidate email address is required." });
    }
    if (!documentTitle) {
      return jsonResponse(400, { sent: false, error: "Document title is required." });
    }

    const safeCandidateName = candidateName || "Candidate";
    const safePurpose = purpose || "Please review, sign, and upload your completed document in the portal.";
    const hasPayment = Number.isFinite(numericAmount) && numericAmount > 0;
    const amountFormatted = hasPayment
      ? numericAmount % 1 === 0
        ? numericAmount.toFixed(0)
        : numericAmount.toFixed(2)
      : "";
    const formattedPayment = hasPayment
      ? currency.toUpperCase() === "EUR"
        ? `€${amountFormatted} EUR`
        : `${currency.toUpperCase()} ${amountFormatted}`
      : "";
    const portalUrl = "https://dmrec.in.net/portal";

    const subject = `New Document Ready in Your DMREC Portal: ${documentTitle}`;

    const textLines = [
      `Dear ${safeCandidateName},`,
      "",
      `Your recruitment coordinator has uploaded a new official document to your DMREC Candidate Portal for your review and response.`,
      "",
      `Document Title: ${documentTitle}`,
      `Official Case Notice: ${safePurpose}`,
      ...(hasPayment ? [`Processing Fee: ${formattedPayment}`] : []),
      "",
      "How to complete this request:",
      `1. Open your DMREC Candidate Portal (${portalUrl}) and sign in with your registered email and password.`,
      '2. Go to the "Action Requests & Receipts" tab.',
      "3. Download the official document, review all details, and complete your signature.",
      hasPayment
        ? `4. Upload your signed document along with your ${formattedPayment} payment receipt and submit.`
        : "4. Upload your signed document copy and click Submit.",
      "",
      `Direct Portal Link: ${portalUrl}`,
      "",
      "If you have any questions, please message your coordinator directly inside the portal Support tab.",
      "",
      "Best regards,",
      senderName,
      "Denmark Seasonal Recruitment Schemes",
    ];

    const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0f172a;padding:20px 28px;border-bottom:3px solid #10b981;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#10b981;">
                DMREC Candidate Portal
              </div>
              <div style="font-size:18px;font-weight:700;color:#ffffff;margin-top:4px;">
                Document &amp; Action Request Ready
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.6;color:#334155;">
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(safeCandidateName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">
                Your recruitment coordinator has placed a new official document in your DMREC Candidate Portal for your review and submission.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">
                      Document Title
                    </div>
                    <div style="font-size:15px;font-weight:700;color:#0f172a;margin-bottom:14px;">
                      ${escapeHtml(documentTitle)}
                    </div>

                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">
                      Official Case Notice
                    </div>
                    <div style="font-size:14px;color:#334155;white-space:pre-wrap;margin-bottom:${hasPayment ? "14px" : "0"};">
                      ${escapeHtml(safePurpose)}
                    </div>

                    ${
                      hasPayment
                        ? `<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">
                             Processing Fee
                           </div>
                           <div style="font-size:15px;font-weight:700;color:#047857;">
                             Processing Fee: ${escapeHtml(formattedPayment)}
                           </div>`
                        : ""
                    }
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 10px 0;font-weight:700;color:#0f172a;">How to complete this request:</p>
              <ol style="margin:0 0 22px 0;padding-left:20px;color:#334155;">
                <li style="margin-bottom:6px;">Sign in to your DMREC Candidate Portal using your registered email and password.</li>
                <li style="margin-bottom:6px;">Open the <strong>Action Requests &amp; Receipts</strong> tab.</li>
                <li style="margin-bottom:6px;">Download the official file, review all terms, and apply your signature.</li>
                <li>${
                  hasPayment
                    ? `Upload your signed document and your <strong>${escapeHtml(formattedPayment)}</strong> payment receipt to complete submission.`
                    : "Upload your signed document copy and click Submit."
                }</li>
              </ol>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#10b981;">
                    <a href="${portalUrl}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#0f172a;text-decoration:none;">
                      Open Candidate Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#64748b;">
                Need assistance? Reply to your coordinator directly through the Coordinator Support tab inside your portal.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              ${escapeHtml(senderName)} &middot; Denmark Seasonal Recruitment Schemes
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const info = await transporter.sendMail({
      from: `"${senderName}" <${smtpFromEmail}>`,
      to: candidateEmail,
      replyTo: smtpFromEmail,
      subject,
      text: textLines.join("\n"),
      html: htmlBody,
    });

    return jsonResponse(200, {
      sent: true,
      messageId: info.messageId,
      recipient: candidateEmail,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to dispatch SMTP email.";
    console.error("[notify-document-dispatch]", message);
    return jsonResponse(502, {
      sent: false,
      error: message,
    });
  }
});
