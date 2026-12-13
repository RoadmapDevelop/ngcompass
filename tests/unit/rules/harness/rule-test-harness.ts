/**
 * @fileoverview Deterministic RuleDefinition test harness (ARC-26).
 *
 * Exercises native RuleDefinitions through runSinglePassDefinitions against
 * real TypeScript ASTs, Angular inline/external templates, and TypeChecker contexts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import {
  extractTemplateFromProgram,
  parseHtml,
  parseTs,
} from '../../../../src/languages/index.js';
import {
  Locator,
  sortDiagnostics,
  type ComponentCrossRef,
  type Diagnostic,
  type ProjectContext,
  type RuleContext,
  type RuleDefinition,
  type TemplateAst,
} from '../../../../src/core/index.js';
import { runSinglePassDefinitions } from '../../../../src/analysis/index.js';
import { createAngularTypeIndex } from '../../../../src/frameworks/angular/index.js';

const ANGULAR_CORE_STUB = `
export declare interface Signal<T> { (): T; }
export declare interface WritableSignal<T> extends Signal<T> {
  set(value: T): void;
  update(updater: (current: T) => T): void;
}
export declare function signal<T>(value: T): WritableSignal<T>;
export declare function computed<T>(fn: () => T): Signal<T>;
export declare function effect(fn: () => void, options?: unknown): { destroy(): void };
export declare function untracked<T>(fn: () => T): T;
export declare function inject<T>(token: unknown): T;
export declare function afterNextRender(fn: () => void): void;
export declare function afterRender(fn: () => void): void;
export declare class InjectionToken<T> { constructor(description: string); }
export declare function Injectable(options?: unknown): ClassDecorator;
export declare function Inject(token: unknown): ParameterDecorator;
export declare function Component(options?: unknown): ClassDecorator;
export declare function Directive(options?: unknown): ClassDecorator;
export declare function Input(name?: string): PropertyDecorator;
export declare function Output(name?: string): PropertyDecorator;
export declare class EventEmitter<T> { emit(value?: T): void; subscribe(next?: (v: T) => void): unknown; }
export declare class ChangeDetectorRef { detectChanges(): void; markForCheck(): void; }
export declare class DestroyRef {}
export declare class NgZone { run<T>(fn: () => T): T; runOutsideAngular<T>(fn: () => T): T; }
export declare enum ChangeDetectionStrategy { OnPush = 0, Default = 1 }
`;

const ANGULAR_HTTP_STUB = `
export declare class HttpClient {
  get<T>(url: string): unknown;
  post<T>(url: string, body: unknown): unknown;
}
`;

const RXJS_STUB = `
export declare class Observable<T> {
  pipe(...ops: unknown[]): Observable<T>;
  subscribe(next?: unknown): { unsubscribe(): void };
}
export declare class Subject<T> extends Observable<T> {
  next(value: T): void;
  complete(): void;
  error(err: unknown): void;
}
export declare class BehaviorSubject<T> extends Subject<T> {}
`;

export const RULE_FIXTURES_ROOT = path.resolve(
  process.cwd(),
  'tests/fixtures/rules'
);

export function readRuleFixture(relativePath: string): string {
  return fs.readFileSync(path.join(RULE_FIXTURES_ROOT, relativePath), 'utf8');
}

export interface RunTsRuleOptions {
  readonly filePath?: string;
  readonly project?: ProjectContext;
  readonly crossRef?: ComponentCrossRef;
  readonly options?: Readonly<Record<string, unknown>>;
}

export function runTsRule<TOptions, TNode>(
  rule: RuleDefinition<TOptions, TNode>,
  source: string,
  opts: RunTsRuleOptions = {}
): readonly Diagnostic[] {
  const filePath = opts.filePath ?? '/workspace/src/test.component.ts';
  const { program } = parseTs(source, filePath);
  const ctx: RuleContext = {
    filePath,
    fileContent: source,
    locator: new Locator(source),
    program,
    project: opts.project,
    crossRef: opts.crossRef,
    options: opts.options,
  };
  return sortDiagnostics(
    runSinglePassDefinitions(
      [rule as unknown as RuleDefinition<unknown, unknown>],
      ctx
    ).diagnostics
  );
}

export interface RunTemplateRuleOptions {
  readonly filePath?: string;
  readonly tsSource?: string;
  readonly inline?: boolean;
  readonly crossRef?: ComponentCrossRef;
  readonly project?: ProjectContext;
}

export function runTemplateRule<TOptions, TNode>(
  rule: RuleDefinition<TOptions, TNode>,
  templateSource: string,
  opts: RunTemplateRuleOptions = {}
): readonly Diagnostic[] {
  const tsPath = opts.filePath ?? '/workspace/src/test.component.ts';
  if (opts.inline) {
    const tsSource =
      opts.tsSource ??
      `import { Component } from '@angular/core';\n@Component({ selector: 'app-t', template: \`${templateSource}\` })\nexport class TestComponent {}\n`;
    const { program } = parseTs(tsSource, tsPath);
    const extracted = extractTemplateFromProgram(program);
    const template = extracted.content
      ? (parseHtml(extracted.content, extracted.startOffset) as unknown as TemplateAst)
      : undefined;
    const ctx: RuleContext = {
      filePath: tsPath,
      fileContent: tsSource,
      locator: new Locator(tsSource),
      program,
      template,
      crossRef: opts.crossRef,
      project: opts.project,
    };
    return sortDiagnostics(
      runSinglePassDefinitions(
        [rule as unknown as RuleDefinition<unknown, unknown>],
        ctx
      ).diagnostics
    );
  }

  const htmlPath = tsPath.replace(/\.ts$/, '.html');
  const tsSource = opts.tsSource ?? `export class TestComponent {}\n`;
  const { program } = parseTs(tsSource, tsPath);
  const template = parseHtml(templateSource) as unknown as TemplateAst;
  const ctx: RuleContext = {
    filePath: tsPath,
    fileContent: tsSource,
    locator: new Locator(tsSource),
    program,
    template,
    templateFilePath: htmlPath,
    templateFileContent: templateSource,
    templateLocator: new Locator(templateSource),
    crossRef: opts.crossRef,
    project: opts.project,
  };
  return sortDiagnostics(
    runSinglePassDefinitions(
      [rule as unknown as RuleDefinition<unknown, unknown>],
      ctx
    ).diagnostics
  );
}

let tmpCounter = 0;

export function runTypeAwareRule<TOptions, TNode>(
  rule: RuleDefinition<TOptions, TNode>,
  source: string,
  opts: {
    readonly fileName?: string;
    readonly crossRef?: ComponentCrossRef;
    readonly project?: ProjectContext;
    readonly templateSource?: string;
  } = {}
): readonly Diagnostic[] {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `ngc-rule-harness-${tmpCounter++}-`)
  );
  const write = (rel: string, content: string): void => {
    const full = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };

  try {
    write('node_modules/@angular/core/index.d.ts', ANGULAR_CORE_STUB);
    write(
      'node_modules/@angular/core/package.json',
      JSON.stringify({ name: '@angular/core', types: 'index.d.ts' })
    );
    write('node_modules/@angular/common/http.d.ts', ANGULAR_HTTP_STUB);
    write(
      'node_modules/@angular/common/package.json',
      JSON.stringify({
        name: '@angular/common',
        exports: { './http': { types: './http.d.ts' } },
      })
    );
    write('node_modules/rxjs/index.d.ts', RXJS_STUB);
    write(
      'node_modules/rxjs/package.json',
      JSON.stringify({ name: 'rxjs', types: 'index.d.ts' })
    );

    const relFile = opts.fileName ?? 'src/test.component.ts';
    const filePath = path.join(tmpDir, relFile);
    write(relFile, source);

    const tsProgram = ts.createProgram({
      rootNames: [filePath],
      options: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Node10,
        experimentalDecorators: true,
        strict: false,
        noEmit: true,
        baseUrl: tmpDir,
        paths: {
          '@angular/common/http': ['node_modules/@angular/common/http.d.ts'],
        },
      },
    });
    const sourceFile = tsProgram.getSourceFile(filePath);
    const { program } = parseTs(source, filePath);
    const template = opts.templateSource
      ? (parseHtml(opts.templateSource) as unknown as TemplateAst)
      : undefined;

    const ctx: RuleContext = {
      filePath,
      fileContent: source,
      locator: new Locator(source),
      program,
      sourceFile,
      typeChecker: tsProgram.getTypeChecker(),
      angularTypes: createAngularTypeIndex(tsProgram),
      crossRef: opts.crossRef,
      project: opts.project,
      template,
    };
    return sortDiagnostics(
      runSinglePassDefinitions(
        [rule as unknown as RuleDefinition<unknown, unknown>],
        ctx
      ).diagnostics
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
