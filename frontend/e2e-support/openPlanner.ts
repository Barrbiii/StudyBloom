type PlannerPage = {
  goto: (url: string) => Promise<unknown>;
  request: { get: (url: string) => Promise<{ ok: () => boolean; status: () => number }> };
};
/** Only initial, read-only navigation may retry Chromium's explicit network-change abort.
 * Assertions and API mutations stay outside this helper and are never replayed.
 */
export async function openPlanner(page: PlannerPage) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await page.goto('/'); }
    catch (error) {
      if (!String(error).includes('net::ERR_NETWORK_CHANGED') || attempt === 2) throw error;
      const ready = await page.request.get('/api/ready');
      if (!ready.ok()) throw new Error(`Повтор навигации отменён: ready вернул HTTP ${ready.status()}`);
      // Backoff for Chromium's OS network-change notification, not an assertion delay.
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
}
