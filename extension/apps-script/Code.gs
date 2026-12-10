/**
 * SweJobs → Gmail drafts bridge. Runs in YOUR Google account; SweJobs never sees your Google password.
 *
 * What it does: creates drafts in your Gmail, and reports whether each draft was sent or answered.
 * What it never does: send, reply or forward. You press Send yourself in Gmail on the web, which is
 * where Mailsuite and Snov.io add their tracking.
 *
 * Setup (once):
 *   1. script.google.com → New project → paste this file.
 *   2. Project Settings → Script Properties → add SWEJOBS_SECRET = the secret shown in SweJobs.
 *   3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
 *      ("Anyone" only makes the URL reachable; every request without the secret is refused.)
 *   4. Pick "authorizeGmail" in the toolbar's function menu → Run → allow access (tick "Select all").
 *   5. Copy the /exec URL and paste it into SweJobs → Outreach → Connect Gmail.
 */

// SweJobs compares this to know whether drafts can carry your CV. Bump it whenever this file changes.
var VERSION = "2026-12-14";
var MAX_DRAFTS = 25;
var MAX_STATUS = 200;

function doPost(e) {
  var request;
  try {
    request = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return reply_({ ok: false, error: "Bad JSON" });
  }

  var secret = PropertiesService.getScriptProperties().getProperty("SWEJOBS_SECRET");
  if (!secret || request.secret !== secret) {
    return reply_({ ok: false, error: "Bad secret" });
  }

  try {
    if (request.action === "ping") return reply_({ ok: true, email: me_(), version: VERSION });
    if (request.action === "createDrafts") return reply_({ ok: true, results: createDrafts_(request.drafts || []) });
    if (request.action === "status") return reply_({ ok: true, results: status_(request.items || []) });
    return reply_({ ok: false, error: "Unknown action" });
  } catch (err) {
    return reply_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** Run this once from the editor: Google then asks for Gmail access. It only counts your drafts. */
function authorizeGmail() {
  Logger.log("Gmail access OK (" + GmailApp.getDrafts().length + " drafts)");
}

function doGet() {
  return reply_({ ok: true, app: "swejobs-gmail-drafts", version: VERSION });
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function me_() {
  return String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
}

function createDrafts_(drafts) {
  return drafts.slice(0, MAX_DRAFTS).map(function (draft) {
    try {
      if (!draft.to || String(draft.to).indexOf("@") < 1) throw new Error("Invalid email");
      var attachments = attachments_(draft.attachments);
      var options = { htmlBody: String(draft.html || "") };
      if (attachments.length) options.attachments = attachments;
      var created = GmailApp.createDraft(String(draft.to), String(draft.subject || ""), String(draft.text || ""), options);
      var message = created.getMessage();
      return {
        key: draft.key,
        attached: attachments.length,
        draftId: created.getId(),
        messageId: message.getId(),
        threadId: message.getThread().getId(),
      };
    } catch (err) {
      return { key: draft.key, error: String(err && err.message ? err.message : err) };
    }
  });
}

// Files sent by SweJobs (your CV) as base64 in the request body. At most 2 files, 5 MB each.
function attachments_(list) {
  if (!list || !list.length) return [];
  return list.slice(0, 2).map(function (file) {
    var bytes = Utilities.base64Decode(String(file.base64 || ""));
    if (bytes.length > 5 * 1024 * 1024) throw new Error("Attachment too large");
    return Utilities.newBlob(bytes, String(file.mimeType || "application/pdf"), String(file.name || "CV.pdf"));
  });
}

function draftExists_(draftId) {
  if (!draftId) return false;
  try {
    var draft = GmailApp.getDraft(draftId);
    return !!(draft && draft.getMessage());
  } catch (err) {
    return false;
  }
}

function status_(items) {
  var myEmail = me_();
  return items.slice(0, MAX_STATUS).map(function (item) {
    var result = { key: item.key, draftExists: draftExists_(item.draftId), sentAt: null, repliedAt: null };
    if (!item.threadId) return result;
    var thread;
    try {
      thread = GmailApp.getThreadById(item.threadId);
    } catch (err) {
      return result;
    }
    if (!thread) return result;

    var messages = thread.getMessages();
    var sentAt = null;
    for (var i = 0; i < messages.length; i++) {
      var message = messages[i];
      if (message.isDraft()) continue;
      var fromMe = String(message.getFrom() || "").toLowerCase().indexOf(myEmail) !== -1;
      if (fromMe && !sentAt) {
        sentAt = message.getDate();
        result.sentAt = sentAt.toISOString();
      } else if (!fromMe && sentAt && message.getDate() > sentAt) {
        result.repliedAt = message.getDate().toISOString();
        break;
      }
    }
    return result;
  });
}
