const outcomes = new Set(['sent', 'needs-item', 'limited', 'failed']);

export async function scanReportFeedback(key, send, timeoutMs = 8000) {
  if (!key) return 'needs-item';
  let timer;
  try {
    const reply = await Promise.race([
      Promise.resolve().then(() => send(key)),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve('unconfirmed'), timeoutMs);
      }),
    ]);
    return outcomes.has(reply) || reply === 'unconfirmed' ? reply : 'failed';
  } catch {
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}
