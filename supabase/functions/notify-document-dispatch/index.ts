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

const formatZoomScheduleCet = (rawDateTime: string): string => {
  const trimmed = rawDateTime.trim();
  if (!trimmed) return "";
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return `${trimmed} (CET / Europe/Copenhagen)`;
  }
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Copenhagen",
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZoneName: "short",
    }).format(parsed);
    return `${formatted} (Europe/Copenhagen)`;
  } catch {
    return `${trimmed} (CET / Europe/Copenhagen)`;
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { sent: false, error: "Method not allowed. Use POST." });
  }

  try {
    const smtpHost = Deno.env.get("SMTP_HOST")?.trim() || "mail.smtp2go.com";
    const smtpPortRaw = Number(Deno.env.get("SMTP_PORT")?.trim() || "587");
    const smtpPort = Number.isFinite(smtpPortRaw) && smtpPortRaw > 0 ? smtpPortRaw : 587;
    const smtpUser = Deno.env.get("SMTP2GO_USERNAME")?.trim() || Deno.env.get("SMTP_USER")?.trim() || "";
    const smtpPass = Deno.env.get("SMTP2GO_PASSWORD")?.trim() || Deno.env.get("SMTP_PASS")?.trim() || "";
    const smtpFromEmail =
      Deno.env.get("SMTP_FROM_EMAIL")?.trim() ||
      Deno.env.get("SMTP2GO_FROM_EMAIL")?.trim() ||
      (smtpUser.includes("@") ? smtpUser : "noreply@dmrec.in.net");
    const senderName = Deno.env.get("SMTP_FROM_NAME")?.trim() || "DMREC Coordinator Desk";
    const portalBaseUrl = (Deno.env.get("PORTAL_BASE_URL")?.trim() || "https://www.dmrec.in.net/portal").replace(/\/+$/, "");

    if (!smtpUser || !smtpPass) {
      return jsonResponse(500, {
        sent: false,
        error: "SMTP2GO_USERNAME/SMTP_USER or SMTP2GO_PASSWORD/SMTP_PASS secret is not configured in Supabase Edge Function secrets.",
      });
    }

    const payload = await req.json();
    const rawEventType = String(payload?.eventType || payload?.type || "dispatched").trim().toLowerCase();
    const eventType =
      rawEventType === "final_approval_zoom"
        ? "final_approval_zoom"
        : rawEventType === "approved"
        ? "approved"
        : rawEventType === "signed_confirmation" || rawEventType === "signed"
        ? "signed_confirmation"
        : "dispatched";

    // Support both direct client invoke payload AND Supabase Database Webhook payload ({ record })
    const candidateId = String(payload?.candidateId || payload?.record?.candidate_id || "").trim();
    let candidateName = String(payload?.candidateName || payload?.fullName || "").trim();
    let candidateEmail = String(payload?.candidateEmail || payload?.email || "").trim().toLowerCase();
    const documentTitle = String(payload?.documentTitle || payload?.record?.name || "").trim();
    let purpose = String(payload?.purpose || "").trim();
    let currency = String(payload?.currency || "EUR").trim().toUpperCase();
    let numericAmount = Number(payload?.paymentAmount ?? 0);
    const hasPaymentReceipt = Boolean(payload?.hasPaymentReceipt);
    let attachedFileNames: string[] = Array.isArray(payload?.attachedFileNames)
      ? payload.attachedFileNames.map((n: unknown) => String(n || "").trim()).filter(Boolean)
      : [];
    let fileCount = Number(payload?.fileCount || 0);

    let zoomDateTime = String(
      payload?.zoomScheduledAt || payload?.zoomDateTime || payload?.zoom_date_time || ""
    ).trim();
    if (!zoomDateTime && (payload?.zoom_date || payload?.zoom_time)) {
      zoomDateTime = `${String(payload?.zoom_date || "").trim()} ${String(payload?.zoom_time || "").trim()}`.trim();
    }
    const defaultFinalZoomLink = "https://us05web.zoom.us/j/85696753375?pwd=4ywXvcbbDakYem4etrX8Up9H5iKDxF.1";
    const defaultZoomLinkEnv = Deno.env.get("DEFAULT_ZOOM_LINK")?.trim() || "";
    const zoomTopic = String(payload?.zoomTopic || payload?.zoom_topic || "Denmark Seasonal Facial Verification").trim();
    let zoomMeetingId = String(payload?.zoomMeetingId || payload?.zoom_meeting_id || "").trim();
    let zoomPasscode = String(payload?.zoomPasscode || payload?.zoom_passcode || "").trim();
    let zoomLink = String(payload?.zoomLink || payload?.zoom_link || defaultZoomLinkEnv || "").trim();

    // If invoked via DB webhook on dossier_documents, extract workflow metadata from signature_data
    if (payload?.record?.signature_data) {
      try {
        const wf = JSON.parse(String(payload.record.signature_data));
        if (!purpose && typeof wf?.purpose === "string") purpose = wf.purpose.trim();
        if (!numericAmount && wf?.numericAmount) numericAmount = Number(wf.numericAmount);
        if (wf?.currency) currency = String(wf.currency).toUpperCase();
        if (attachedFileNames.length === 0 && Array.isArray(wf?.officialFiles)) {
          attachedFileNames = wf.officialFiles
            .map((f: { name?: string }) => String(f?.name || "").trim())
            .filter(Boolean);
        }
      } catch {
        // Ignore non-JSON signature_data
      }
    }
    if (!fileCount) fileCount = attachedFileNames.length || 1;

    // Look up candidate name/email/Zoom schedule from public.candidates if missing in payload
    if ((!candidateEmail || !candidateName || (eventType === "approved" && !zoomDateTime && !zoomLink)) && candidateId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceRoleKey) {
        const adminClient = createClient(supabaseUrl, serviceRoleKey);
        const { data: candidateRow } = await adminClient
          .from("candidates")
          .select("full_name, email, kyc_note")
          .eq("id", candidateId)
          .maybeSingle();
        if (candidateRow) {
          if (!candidateName && candidateRow.full_name) candidateName = String(candidateRow.full_name).trim();
          if (!candidateEmail && candidateRow.email) candidateEmail = String(candidateRow.email).trim().toLowerCase();
          if (eventType === "approved" && candidateRow.kyc_note) {
            try {
              const parsedNote = JSON.parse(String(candidateRow.kyc_note));
              const video = parsedNote?.processMeta?.videoInterview;
              if (video && typeof video === "object") {
                if (!zoomDateTime && video.scheduledAt) zoomDateTime = String(video.scheduledAt).trim();
                if (!zoomMeetingId && video.meetingId) zoomMeetingId = String(video.meetingId).trim();
                if (!zoomPasscode && video.passcode) zoomPasscode = String(video.passcode).trim();
                if (!zoomLink && video.meetingUrl) zoomLink = String(video.meetingUrl).trim();
              }
            } catch {
              // Ignore non-JSON kyc_note
            }
          }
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
    const hasMultipleFiles = fileCount > 1 || attachedFileNames.length > 1;
    const effectiveFileCount = Math.max(fileCount, attachedFileNames.length);
    const portalUrl = portalBaseUrl;
    const signedAtLabel = String(payload?.signedAt || new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })).trim();
    const signedFileNames: string[] = Array.isArray(payload?.signedFileNames)
      ? payload.signedFileNames.map((n: unknown) => String(n || "").trim()).filter(Boolean)
      : [];
    const safeZoomUrl = /^https?:\/\//i.test(zoomLink) ? zoomLink : "";
    const finalZoomUrl = safeZoomUrl || defaultFinalZoomLink;
    const finalZoomMeetingId = zoomMeetingId || "856 9675 3375";
    const finalZoomPasscode = zoomPasscode || "Fu7mH9";
    const hasZoomSchedule = Boolean(zoomDateTime || zoomMeetingId || zoomPasscode || safeZoomUrl);
    const formattedZoomDateCet = zoomDateTime ? formatZoomScheduleCet(zoomDateTime) : "";
    const zoomScheduledLabel = String(payload?.zoomScheduledLabel || formattedZoomDateCet || zoomDateTime).trim();

    const subject =
      eventType === "final_approval_zoom"
        ? `Official Approval Confirmed — Denmark Seasonal Scheme 2027 & Zoom Session`
        : eventType === "approved"
        ? `Document Verified & Approved — Next Step: Zoom Verification (${documentTitle})`
        : eventType === "signed_confirmation"
        ? `Signed Copy & €15 Receipt Confirmation — ${documentTitle}`
        : `New Document Ready to Sign in Your DMREC Portal: ${documentTitle}`;

    const textLines =
      eventType === "final_approval_zoom"
        ? [
            `Dear ${safeCandidateName},`,
            "",
            `CONGRATULATIONS — OFFICIAL APPROVAL CONFIRMED (DENMARK SEASONAL SCHEME 2027)`,
            `Your signed onboarding documents (${documentTitle}) and €15 subscription/approval fee receipt have been verified and officially approved by the DMREC Coordinator Desk.`,
            "",
            "SCHEDULED ZOOM VERIFICATION SESSION (APPROX. 2–3 HOURS AFTER APPROVAL)",
            ...(zoomScheduledLabel ? [`Scheduled Date & Time: ${zoomScheduledLabel}`] : []),
            `Join Zoom Meeting: ${finalZoomUrl}`,
            `Topic: ${zoomTopic}`,
            `Meeting ID: ${finalZoomMeetingId}`,
            `Passcode: ${finalZoomPasscode}`,
            "",
            `Candidate Portal: ${portalUrl}`,
            "",
            "Please keep your original passport, camera, and microphone ready 10 minutes before the scheduled start time.",
            "",
            "Best regards,",
            senderName,
            "Denmark Seasonal Recruitment Schemes",
          ]
        : eventType === "approved"
        ? [
            `Dear ${safeCandidateName},`,
            "",
            `Your submitted document "${documentTitle}"${hasPaymentReceipt || hasPayment ? " and payment receipt" : ""} have been officially verified and approved by the Coordinator Desk.`,
            "",
            "NEXT STEP: JOIN SCHEDULED ZOOM VERIFICATION & CONTINUE VISA PROCESS",
            ...(hasZoomSchedule
              ? [
                  ...(formattedZoomDateCet ? [`Scheduled Time (CET / Europe/Copenhagen): ${formattedZoomDateCet}`] : []),
                  ...(zoomMeetingId ? [`Zoom Meeting ID: ${zoomMeetingId}`] : []),
                  ...(zoomPasscode ? [`Passcode: ${zoomPasscode}`] : []),
                  ...(safeZoomUrl ? [`Join Zoom Verification: ${safeZoomUrl}`] : []),
                ]
              : [
                  "Kindly join your next scheduled Zoom verification session (check your Candidate Portal for your assigned schedule and Meeting ID) to continue your visa processing ahead.",
                ]),
            "",
            `Candidate Portal: ${portalUrl}`,
            "",
            "Please keep your original passport ready before joining your Zoom verification call.",
            "",
            "Best regards,",
            senderName,
            "Denmark Seasonal Recruitment Schemes",
          ]
        : eventType === "signed_confirmation"
        ? [
            `Dear ${safeCandidateName},`,
            "",
            `This is a confirmation copy that you have digitally signed and submitted your official document pack on ${signedAtLabel}.`,
            "",
            `Document Pack: ${documentTitle}`,
            `Status: Submitted — Under Coordinator Review`,
            ...(signedFileNames.length > 0
              ? [
                  "Final Signed PDF Copies Saved to Your Dossier:",
                  ...signedFileNames.map((n, idx) => `${idx + 1}. ${n}`),
                ]
              : []),
            "",
            `You can review or download your final stamped signed PDFs anytime from your Candidate Portal: ${portalUrl}`,
            "",
            "Best regards,",
            senderName,
            "Denmark Seasonal Recruitment Schemes",
          ]
        : [
            `Dear ${safeCandidateName},`,
            "",
            hasMultipleFiles
              ? `Your recruitment coordinator has prepared and dispatched ${effectiveFileCount} official documents to your DMREC Candidate Portal for your review, signature, and submission.`
              : `Your recruitment coordinator has uploaded a new official document to your DMREC Candidate Portal for your review and response.`,
            "",
            `Document Title: ${documentTitle}`,
            `Official Case Notice: ${safePurpose}`,
            ...(hasMultipleFiles
              ? [
                  `Attached Official Files (${effectiveFileCount}): ${
                    attachedFileNames.length > 0
                      ? attachedFileNames.map((name, idx) => `${idx + 1}. ${name}`).join(", ")
                      : `${effectiveFileCount} files`
                  }`,
                ]
              : []),
            ...(hasPayment ? [`Processing Fee: ${formattedPayment}`] : []),
            "",
            "How to sign and submit:",
            `1. Open your DMREC Candidate Portal (${portalUrl}) and sign in with your registered email and password.`,
            '2. Open the "Action Requests & Receipts" tab (or click Review & Sign on the popup).',
            "3. Preview each document, draw your electronic signature, check the confirmation box, and click Sign & Submit.",
            "",
            `Sign Now on Portal: ${portalUrl}`,
            "",
            "If you have any questions, please message your coordinator directly inside the portal Support tab.",
            "",
            "Best regards,",
            senderName,
            "Denmark Seasonal Recruitment Schemes",
          ];

    const headerSubtitle =
      eventType === "final_approval_zoom"
        ? "Official Approval &amp; Zoom Session Scheduled"
        : eventType === "approved"
        ? "Document Verified &amp; Approved"
        : eventType === "signed_confirmation"
        ? "Signed Document Confirmation Copy"
        : "Document &amp; Action Request Ready";

    const finalApprovalZoomBodyHtml = `
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(safeCandidateName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">
                Congratulations! Your signed dossier documents (<strong>${escapeHtml(documentTitle)}</strong>) and
                <strong>&euro;15 subscription &amp; approval fee receipt</strong> have been verified and officially approved under the
                <strong>Denmark Seasonal Scheme 2027</strong>.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#047857;margin-bottom:6px;">
                      Official Approval Confirmation
                    </div>
                    <div style="font-size:15px;font-weight:700;color:#065f46;margin-bottom:4px;">
                      Denmark Seasonal Scheme 2027 &mdash; Approved
                    </div>
                    <div style="font-size:13px;color:#047857;">
                      Signed Europass CV, Cover Letter, Official Sponsorship Letter &amp; &euro;15 fee clearance recorded.
                    </div>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px;">
                    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#0f172a;margin-bottom:8px;">
                      Scheduled Zoom Verification Session (Approx. 2&ndash;3 Hours After Approval)
                    </div>
                    ${
                      zoomScheduledLabel
                        ? `<div style="font-size:14px;color:#0f172a;margin-bottom:12px;"><strong>Scheduled Date &amp; Time:</strong> ${escapeHtml(zoomScheduledLabel)}</div>`
                        : ""
                    }
                    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 14px 0;">
                      <tr>
                        <td align="center" style="border-radius:8px;background-color:#0f172a;">
                          <a href="${escapeHtml(finalZoomUrl)}" target="_blank" style="display:inline-block;padding:11px 20px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">
                            Join Scheduled Zoom Meeting &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                    <div style="padding-top:12px;border-top:1px solid #e2e8f0;font-size:13px;color:#334155;line-height:1.65;">
                      <div><strong>Topic:</strong> ${escapeHtml(zoomTopic)}</div>
                      <div><strong>Meeting ID:</strong> <span style="font-family:monospace;">${escapeHtml(finalZoomMeetingId)}</span></div>
                      <div><strong>Passcode:</strong> <span style="font-family:monospace;">${escapeHtml(finalZoomPasscode)}</span></div>
                      <div style="margin-top:4px;word-break:break-all;"><strong>Join Link:</strong> <a href="${escapeHtml(finalZoomUrl)}" target="_blank" style="color:#0f172a;">${escapeHtml(finalZoomUrl)}</a></div>
                    </div>
                  </td>
                </tr>
              </table>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#10b981;">
                    <a href="${portalUrl}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#0f172a;text-decoration:none;">
                      Open DMREC Candidate Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#64748b;">
                Please keep your original passport ready and test your camera and microphone 10 minutes before the session starts.
              </p>`;

    const approvedBodyHtml = `
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(safeCandidateName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">
                Your submitted document <strong>${escapeHtml(documentTitle)}</strong>${hasPaymentReceipt || hasPayment ? " and payment receipt" : ""} have been officially <strong>verified and approved</strong> by the Coordinator Desk.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#047857;margin-bottom:6px;">
                      Verification Status
                    </div>
                    <div style="font-size:15px;font-weight:700;color:#065f46;margin-bottom:4px;">
                      Approved &amp; Verified: ${escapeHtml(documentTitle)}
                    </div>
                    ${
                      hasPaymentReceipt || hasPayment
                        ? `<div style="font-size:13px;color:#047857;">
                             Payment receipt clearance confirmed${formattedPayment ? ` (${escapeHtml(formattedPayment)})` : ""}.
                           </div>`
                        : ""
                    }
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px;">
                    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#0f172a;margin-bottom:8px;">
                      Next Step: Join Scheduled Zoom Verification &amp; Continue Visa Process
                    </div>
                    ${
                      hasZoomSchedule
                        ? `
                          <p style="margin:0 0 12px 0;font-size:13px;color:#334155;">
                            Your Zoom biometric &amp; dossier verification session details are shown below (times shown in <strong>CET / Europe/Copenhagen</strong>):
                          </p>
                          ${
                            formattedZoomDateCet
                              ? `<div style="font-size:13px;color:#0f172a;margin-bottom:6px;"><strong>Date &amp; Time:</strong> ${escapeHtml(formattedZoomDateCet)}</div>`
                              : ""
                          }
                          ${
                            zoomMeetingId
                              ? `<div style="font-size:13px;color:#0f172a;margin-bottom:6px;"><strong>Zoom Meeting ID:</strong> <span style="font-family:monospace;">${escapeHtml(zoomMeetingId)}</span></div>`
                              : ""
                          }
                          ${
                            zoomPasscode
                              ? `<div style="font-size:13px;color:#0f172a;margin-bottom:12px;"><strong>Passcode:</strong> <span style="font-family:monospace;">${escapeHtml(zoomPasscode)}</span></div>`
                              : ""
                          }
                          ${
                            safeZoomUrl
                              ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:8px;">
                                   <tr>
                                     <td align="center" style="border-radius:8px;background-color:#0f172a;">
                                       <a href="${escapeHtml(safeZoomUrl)}" target="_blank" style="display:inline-block;padding:10px 18px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">
                                         Join Zoom Verification &rarr;
                                       </a>
                                     </td>
                                   </tr>
                                 </table>`
                              : ""
                          }
                        `
                        : `
                          <p style="margin:0;font-size:14px;color:#334155;line-height:1.6;">
                            Kindly join your next scheduled Zoom verification session (check your Candidate Portal for your assigned schedule and Meeting ID) to continue your visa processing ahead.
                          </p>
                        `
                    }
                  </td>
                </tr>
              </table>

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
                Please keep your original passport ready before joining your verification call. For questions, message your coordinator inside the portal Support tab.
              </p>`;

    const dispatchedBodyHtml = `
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(safeCandidateName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">
                ${
                  hasMultipleFiles
                    ? `Your recruitment coordinator has placed <strong>${effectiveFileCount} official documents</strong> in your DMREC Candidate Portal for your review and submission.`
                    : "Your recruitment coordinator has placed a new official document in your DMREC Candidate Portal for your review and submission."
                }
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
                    <div style="font-size:14px;color:#334155;white-space:pre-wrap;margin-bottom:${hasMultipleFiles || hasPayment ? "14px" : "0"};">
                      ${escapeHtml(safePurpose)}
                    </div>

                    ${
                      hasMultipleFiles
                        ? `<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:6px;">
                             Attached Official Files (${effectiveFileCount})
                           </div>
                           <ul style="margin:0 0 ${hasPayment ? "14px" : "0"} 0;padding-left:18px;font-size:13px;color:#0f172a;">
                             ${
                               attachedFileNames.length > 0
                                 ? attachedFileNames
                                     .map(
                                       (fileName, idx) =>
                                         `<li style="margin-bottom:3px;"><strong>${idx + 1}.</strong> ${escapeHtml(fileName)}</li>`
                                     )
                                     .join("")
                                 : `<li>${effectiveFileCount} official files available in portal</li>`
                             }
                           </ul>`
                        : ""
                    }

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
                <li style="margin-bottom:6px;">${
                  hasMultipleFiles
                    ? `Download all ${effectiveFileCount} official files, review all terms, and apply your signatures.`
                    : "Download the official file, review all terms, and apply your signature."
                }</li>
                <li>${
                  hasPayment
                    ? `Upload your signed document${hasMultipleFiles ? "(s) (or a combined PDF)" : ""} and your <strong>${escapeHtml(formattedPayment)}</strong> payment receipt to complete submission.`
                    : `Upload your signed document copy${hasMultipleFiles ? "(s) (or a combined PDF)" : ""} and click Submit.`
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
              </p>`;

    const signedConfirmationBodyHtml = `
              <p style="margin:0 0 16px 0;">Dear <strong>${escapeHtml(safeCandidateName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">
                Thank you. This email serves as your official confirmation copy that you have digitally signed and submitted
                <strong>${escapeHtml(documentTitle)}</strong> on <strong>${escapeHtml(signedAtLabel)}</strong>.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#047857;margin-bottom:6px;">
                      Submission Confirmation
                    </div>
                    <div style="font-size:15px;font-weight:700;color:#065f46;margin-bottom:8px;">
                      Status: Signed &mdash; Under Coordinator Review
                    </div>
                    ${
                      signedFileNames.length > 0
                        ? `<div style="font-size:12px;font-weight:700;color:#047857;margin-bottom:4px;">Final Stamped Signed PDFs:</div>
                           <ul style="margin:0;padding-left:18px;font-size:13px;color:#065f46;">
                             ${signedFileNames
                               .map((name, idx) => `<li style="margin-bottom:3px;"><strong>${idx + 1}.</strong> ${escapeHtml(name)}</li>`)
                               .join("")}
                           </ul>`
                        : ""
                    }
                  </td>
                </tr>
              </table>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#10b981;">
                    <a href="${portalUrl}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#0f172a;text-decoration:none;">
                      View Signed Documents in Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#64748b;">
                Our Coordinator Desk will now perform final verification of your signed documents and update your dossier stage.
              </p>`;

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
                ${headerSubtitle}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.6;color:#334155;">
              ${
                eventType === "final_approval_zoom"
                  ? finalApprovalZoomBodyHtml
                  : eventType === "approved"
                  ? approvedBodyHtml
                  : eventType === "signed_confirmation"
                  ? signedConfirmationBodyHtml
                  : dispatchedBodyHtml
              }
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
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      requireTLS: smtpPort === 587,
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
