export interface WebhookPayload {
  event: "PO_DISPATCHED" | "ESCROW_RELEASED" | "REWORK_REQUESTED";
  title: string;
  orderCode: string;
  summary: string;
  details: Record<string, string | number>;
}

export interface WebhookResult {
  delivered: boolean;
  channel: "telegram" | "discord" | "sandbox";
  statusCode: number | null;
  sentAt: string;
  messagePreview: string;
  error?: string;
}

function formatMessage(payload: WebhookPayload): string {
  const detailLines = Object.entries(payload.details)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join("\n");

  return `[KonveksAI | ${payload.event}]\n${payload.title} (${payload.orderCode})\n${payload.summary}\n${detailLines}`;
}

export async function sendExternalWebhook(
  payload: WebhookPayload
): Promise<WebhookResult> {
  const sentAt = new Date().toISOString();
  const messagePreview = formatMessage(payload);

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (telegramToken && telegramChatId) {
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${telegramToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: telegramChatId,
            text: messagePreview,
          }),
          signal: AbortSignal.timeout(6000),
        }
      );

      return {
        delivered: response.ok,
        channel: "telegram",
        statusCode: response.status,
        sentAt,
        messagePreview,
        error: response.ok ? undefined : `Telegram HTTP ${response.status}`,
      };
    } catch (error) {
      return {
        delivered: false,
        channel: "telegram",
        statusCode: null,
        sentAt,
        messagePreview,
        error: error instanceof Error ? error.message : "Telegram request failed",
      };
    }
  }

  const discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (discordWebhookUrl) {
    try {
      const response = await fetch(discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: messagePreview }),
        signal: AbortSignal.timeout(6000),
      });

      return {
        delivered: response.ok,
        channel: "discord",
        statusCode: response.status,
        sentAt,
        messagePreview,
        error: response.ok ? undefined : `Discord HTTP ${response.status}`,
      };
    } catch (error) {
      return {
        delivered: false,
        channel: "discord",
        statusCode: null,
        sentAt,
        messagePreview,
        error: error instanceof Error ? error.message : "Discord request failed",
      };
    }
  }

  // Fallback keeps the demo deterministic when optional webhook env vars are unset.
  return {
    delivered: true,
    channel: "sandbox",
    statusCode: 200,
    sentAt,
    messagePreview,
  };
}
