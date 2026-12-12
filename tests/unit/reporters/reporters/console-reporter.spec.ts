import { describe, it, expect, beforeEach } from 'vitest';
import { ConsoleReporter } from '../../../../src/reporters/console/index.js';
import { createTestOutput } from '../../../../src/reporters/formatting/output.js';
import type { RuleResult } from '../../../../src/core/index.js';
import type { ResultSummary } from '../../../../src/reporters/models/index.js';

const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g;

function stripAnsi(value: string): string {
  return value.replace(ANSI_RE, '');
}

function makeResult(failures: RuleResult['failures']): RuleResult {
  return { ruleName: 'test-rule', failures };
}

function makeFailure(
  overrides: Partial<RuleResult['failures'][0]> = {}
): RuleResult['failures'][0] {
  return {
    filePath: 'src/app.component.ts',
    message: 'Use OnPush change detection',
    line: 5,
    column: 1,
    severity: 'error',
    ruleName: 'prefer-on-push',
    ...overrides,
  };
}

const stats: ResultSummary = {
  scannedFiles: 10,
  totalFiles: 10,
  totalTasks: 20,
  cachedTasks: 5,
  totalErrors: 1,
  totalWarnings: 2,
  failOnSeverity: 'error',
  maxWarnings: 10,
  duration: 123,
};

describe('ConsoleReporter', () => {
  let out: ReturnType<typeof createTestOutput>;
  let reporter: ConsoleReporter;

  beforeEach(() => {
    out = createTestOutput();
    reporter = new ConsoleReporter(out.output);
  });

  describe('report()', () => {
    it('outputs green success message when no violations', () => {
      reporter.summary({ ...stats, totalErrors: 0, totalWarnings: 0 });
      reporter.report([]);
      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('PASS');
      expect(output).toContain('No violations found');
      expect(output).toContain('10 files  no issues');
    });

    it('shows skipped files and excludes them from the no-issues count', () => {
      reporter.summary({
        ...stats,
        totalErrors: 0,
        totalWarnings: 0,
        scannedFiles: 10,
        skippedFiles: 2,
      });
      reporter.report([]);
      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('8 files  no issues');
      expect(output).toContain('2 files skipped');
    });

    it('shows skipped files alongside violations', () => {
      reporter.summary({ ...stats, scannedFiles: 10, skippedFiles: 1 });
      reporter.report([makeResult([makeFailure()])]);
      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('files with violations');
      expect(output).toContain('1 files skipped');
    });

    it('outputs badge, location, right-aligned rule ID, and message for a failure', () => {
      reporter.report([makeResult([makeFailure()])]);
      const output = stripAnsi(out.lines.join('\n'));

      expect(output).toMatch(
        /ERROR\s+src[\\\/]app\.component\.ts:5:1\s+prefer-on-push/
      );
      expect(output).toContain('Use OnPush change detection');
    });

    it('counts errors vs warnings correctly in summary', () => {
      reporter.report([
        makeResult([
          makeFailure({ severity: 'error' }),
          makeFailure({ severity: 'warn', line: 10 }),
        ]),
      ]);
      const summary = out.lines.find((l) => l.includes('violation'))!;
      expect(summary).toContain('2 violations');
      expect(summary).toContain('1 error');
      expect(summary).toContain('1 warning');
      expect(
        out.lines.some((l) => l.includes('ngcompass analyze --format html'))
      ).toBe(true);
    });

    it('outputs passed-with-warnings verdict when warnings are below the configured threshold', () => {
      reporter.summary({ ...stats, totalErrors: 0, totalWarnings: 1 });
      reporter.report([makeResult([makeFailure({ severity: 'warn' })])]);

      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('WARN');
      expect(output).not.toContain('Analysis passed with warnings');
    });

    it('outputs failed verdict when warnings exceed maxWarnings', () => {
      reporter.summary({
        ...stats,
        totalErrors: 0,
        totalWarnings: 2,
        maxWarnings: 1,
      });
      reporter.report([
        makeResult([
          makeFailure({ severity: 'warn' }),
          makeFailure({ severity: 'warn', line: 10 }),
        ]),
      ]);

      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('FAILED');
      expect(output).not.toContain('Analysis failed');
    });

    it('sorts files alphabetically', () => {
      reporter.report([
        makeResult([
          makeFailure({ filePath: '/project/src/z.component.ts' }),
          makeFailure({ filePath: '/project/src/a.component.ts' }),
        ]),
      ]);

      const headerLines = out.lines
        .map(stripAnsi)
        .filter((l) => l.match(/(ERROR|WARN)\s+.*\.component\.ts/));
      expect(headerLines[0]).toContain('a.component.ts');
      expect(headerLines[1]).toContain('z.component.ts');
    });
    it('outputs hint with > chevron when fix is present', () => {
      reporter.report([
        makeResult([makeFailure({ fix: 'Step one. Step two.' })]),
      ]);
      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toMatch(/^>\s+Step one\. Step two\.$/m);
    });

    it('renders bordered TypeScript code frames with active line marker, carets, and hint', () => {
      const tsPath = 'src/app/orders/invalid-triple-nesting.component.ts';
      reporter = new ConsoleReporter(out.output, undefined, {
        readLines: () => [
          ...Array.from({ length: 11 }, (_, i) => `// line ${i + 1}`),
          '// Nested subscribe inside subscribe',
          "of('user').subscribe(user => {",
          "  of('orders').subscribe(orders => {",
          "    of('details').subscribe(details => {",
          '    });',
        ],
      });

      reporter.report([
        makeResult([
          makeFailure({
            filePath: tsPath,
            line: 14,
            column: 5,
            ruleName: 'rxjs-no-nested-subscribe',
            message:
              'Nested subscribe() calls make stream lifetimes harder to reason about and can leak work.',
            fix: 'Flatten the stream with switchMap, mergeMap, concatMap, or exhaustMap.',
          }),
        ]),
      ]);

      const physicalLines = out.lines.flatMap((line) =>
        stripAnsi(line).split('\n')
      );
      expect(
        physicalLines.some((line) =>
          /ERROR\s+.*invalid-triple-nesting\.component\.ts:14:5\s+rxjs-no-nested-subscribe/.test(
            line
          )
        )
      ).toBe(true);
      expect(physicalLines.some((line) => line.startsWith('╭─'))).toBe(true);
      expect(
        physicalLines.some((line) =>
          line.includes('│    12   // Nested subscribe inside subscribe')
        )
      ).toBe(true);
      expect(
        physicalLines.some((line) =>
          line.includes("│  > 14     of('orders').subscribe(orders => {")
        )
      ).toBe(true);
      expect(
        physicalLines.some((line) =>
          line.includes('│           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^')
        )
      ).toBe(true);
      expect(
        physicalLines.some((line) =>
          line.includes("│    15       of('details').subscribe(details => {")
        )
      ).toBe(true);
      expect(physicalLines.some((line) => line.startsWith('╰─'))).toBe(true);
      expect(physicalLines).toContain(
        '> Flatten the stream with switchMap, mergeMap, concatMap, or exhaustMap.'
      );
    });

    it('renders external HTML code frames in a rounded border with aligned gutters', () => {
      const htmlPath = 'src/app.component.html';
      reporter = new ConsoleReporter(out.output, undefined, {
        readLines: () => [
          '<section>',
          '  <button type="button" (click)="save()">{{ label() }}</button>',
          '</section>',
        ],
      });

      reporter.report([
        makeResult([
          makeFailure({
            filePath: htmlPath,
            line: 2,
            column: 3,
            ruleName: 'template-no-call-expression',
          }),
        ]),
      ]);

      const physicalLines = out.lines.flatMap((line) =>
        stripAnsi(line).split('\n')
      );
      expect(physicalLines.some((line) => line.startsWith('╭─'))).toBe(true);
      expect(
        physicalLines.some((line) => line.includes('│     1   <section>'))
      ).toBe(true);
      expect(
        physicalLines.some((line) =>
          line.includes(
            '│  >  2     <button type="button" (click)="save()">{{ label() }}</button>'
          )
        )
      ).toBe(true);
      expect(physicalLines.some((line) => line.includes('│           ^'))).toBe(
        true
      );
      expect(physicalLines.some((line) => line.startsWith('╰─'))).toBe(true);
    });

    it('uses warn instead of warning in compact mode', () => {
      reporter = new ConsoleReporter(out.output, { compact: true });

      reporter.report([makeResult([makeFailure({ severity: 'warn' })])]);

      const output = stripAnsi(out.lines.join('\n'));
      expect(output).toContain('warn');
      expect(output).not.toContain('warning  Use OnPush');
    });

    it('aligns compact recommendations with the violation message', () => {
      reporter = new ConsoleReporter(out.output, { compact: true });

      reporter.report([
        makeResult([
          makeFailure({
            line: 250,
            column: 7,
            severity: 'error',
            message: 'A component subscription without teardown',
            fix: 'Add `takeUntilDestroyed()` before `subscribe()`.',
          }),
        ]),
      ]);

      const physicalLines = out.lines.flatMap((line) =>
        stripAnsi(line).split('\n')
      );
      const failureLine = physicalLines.find((line) =>
        line.includes('A component subscription')
      )!;
      const recommendationLine = physicalLines.find((line) =>
        line.includes('Add `takeUntilDestroyed()`')
      )!;

      expect(recommendationLine.indexOf('→')).toBe(
        failureLine.indexOf('A component subscription')
      );
    });
  });

  describe('summary()', () => {
    it('outputs a concise run summary', () => {
      reporter.summary(stats);
      const line = stripAnsi(out.lines[0]);
      expect(line).toContain('❯ 10 files ·');
      expect(line).toContain('20 checks');
      expect(line).toContain('5 cached');
    });
  });

  describe('progress output', () => {
    it('formats active and completed steps', () => {
      reporter.step('❯ Loading rules...');
      reporter.info('❯ Loaded 18 active rules in 1ms');

      expect(stripAnsi(out.lines[0])).toContain('❯ Loading rules...');
      expect(stripAnsi(out.lines[1])).toContain(
        '❯ Loaded 18 active rules in 1ms'
      );
    });
  });

  describe('error()', () => {
    it('outputs error prefix and message', () => {
      reporter.error(new Error('Something broke'));
      expect(out.errors[0]).toContain('× Analysis failed');
      expect(out.errors[1]).toContain('Something broke');
    });
  });
});
