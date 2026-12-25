// Override just the build-time config in this browser. Real keys must never receive
// simulated milestones, test signups or the gate suites' 150-event buffer stress test.
export async function mockAnalyticsConfig(context, { ph = false, ga = false } = {}) {
  await context.route('**/s3t-analytics.js', async route => {
    const response = await route.fetch();
    const script = await response.text();
    const match = script.match(/\)\((\{"posthogKey":.*\})\);\s*$/);
    if (!match) return route.abort();
    const config = JSON.parse(match[1]);
    if (!ph && !ga && !config.posthogKey && !config.gtagId) return route.fulfill({ response });
    config.posthogKey = ph ? 'phc_test' : '';
    config.gtagId = ga ? 'G-TEST' : '';
    config.signupConversionLabel = ga ? 'signup' : '';
    return route.fulfill({ response, body: script.replace(match[1], JSON.stringify(config)) });
  });
}
