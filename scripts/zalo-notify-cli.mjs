#!/usr/bin/env node
/**
 * Standalone CLI runner for daily Zalo Bot schedule notification.
 * Used by GitHub Actions or manual terminal execution.
 *
 * Env vars:
 *   ZALO_BOT_TOKEN  (required for sending; omit with --preview for dry-run)
 *   ZALO_CHAT_ID    (required for sending; comma-separated for multiple chats)
 *   ZALO_TARGET_DAY ("auto" | "today" | "tomorrow" | "both", default: "auto")
 *   ZALO_API_MODE   ("bot" | "oa", default: "bot")
 */
import handler from "../api/zalo-notify.js";

const args = process.argv.slice(2);
const isPreview = args.includes("--preview");
const dayArgIdx = args.indexOf("--day");
const day = dayArgIdx >= 0 && args[dayArgIdx + 1] ? args[dayArgIdx + 1] : process.env.ZALO_TARGET_DAY || "auto";

const req = {
  method: "GET",
  query: isPreview ? { preview: "1", day } : { day },
  headers: process.env.CRON_SECRET ? { authorization: `Bearer ${process.env.CRON_SECRET}` } : {},
};

let statusCode = 200;
let payload = null;
const res = {
  setHeader() {},
  status(code) {
    statusCode = code;
    return this;
  },
  json(data) {
    payload = data;
    return this;
  },
};

await handler(req, res);

if (isPreview) {
  console.log(payload?.fullText || JSON.stringify(payload, null, 2));
} else {
  console.log(JSON.stringify(payload, null, 2));
}

if (!payload?.ok || statusCode >= 400) {
  process.exit(1);
}
