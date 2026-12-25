import { ANALYTICS } from '../data/launch';
import setup from '../scripts/analytics.js?raw';

// Astro emits one classic script for both BaseLayout and the static SMOOVE OFF entry.
// It installs the queue synchronously, before any inline play wrapper can report a start.
export function GET() {
  return new Response(`(${setup})(${JSON.stringify(ANALYTICS)});`, {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
  });
}
