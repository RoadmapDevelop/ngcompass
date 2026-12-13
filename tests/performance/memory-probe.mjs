/**
 * @fileoverview Lightweight Node --import memory probe for ARC-02 benchmarks.
 *
 * Samples process.memoryUsage() on a non-blocking interval and on process exit,
 * writing peak RSS and heap figures to NGCOMPASS_MEMORY_PROBE_OUT without
 * touching stdout or stderr.
 */
import fs from 'node:fs';

const outPath = process.env.NGCOMPASS_MEMORY_PROBE_OUT;

if (outPath) {
  let peakRssBytes = 0;
  let peakHeapUsedBytes = 0;
  let peakHeapTotalBytes = 0;

  const sample = () => {
    const usage = process.memoryUsage();
    if (usage.rss > peakRssBytes) peakRssBytes = usage.rss;
    if (usage.heapUsed > peakHeapUsedBytes) peakHeapUsedBytes = usage.heapUsed;
    if (usage.heapTotal > peakHeapTotalBytes) {
      peakHeapTotalBytes = usage.heapTotal;
    }
  };

  sample();
  const timer = setInterval(sample, 25);
  timer.unref();

  process.on('exit', () => {
    sample();
    try {
      fs.writeFileSync(
        outPath,
        JSON.stringify({ peakRssBytes, peakHeapUsedBytes, peakHeapTotalBytes }),
        'utf8'
      );
    } catch {
      // Best-effort telemetry write; runner validates missing probe output.
    }
  });
}
