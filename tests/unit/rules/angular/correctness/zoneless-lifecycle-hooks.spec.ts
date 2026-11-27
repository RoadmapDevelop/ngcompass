import { describe, expect, it } from 'vitest';
import { noNgOnInitRule } from '../../../../../packages/rules/src/angular/correctness/no-ngoninit/index.js';
import { noNgOnChangesRule } from '../../../../../packages/rules/src/angular/correctness/no-ngonchanges/index.js';
import { noNgDoCheckRule } from '../../../../../packages/rules/src/angular/correctness/no-ngdocheck/index.js';
import { noNgAfterContentInitRule } from '../../../../../packages/rules/src/angular/correctness/no-ngaftercontentinit/index.js';
import { noNgAfterContentCheckedRule } from '../../../../../packages/rules/src/angular/correctness/no-ngaftercontentchecked/index.js';
import { noNgAfterViewInitRule } from '../../../../../packages/rules/src/angular/correctness/no-ngafterviewinit/index.js';
import { noNgAfterViewCheckedRule } from '../../../../../packages/rules/src/angular/correctness/no-ngafterviewchecked/index.js';
import { noNgOnDestroyRule } from '../../../../../packages/rules/src/angular/correctness/no-ngondestroy/index.js';
import { runTsRule } from '../../harness/rule-test-harness.js';

const HOOK_CASES = [
  { id: 'no-ngoninit', hook: 'ngOnInit', rule: noNgOnInitRule },
  { id: 'no-ngonchanges', hook: 'ngOnChanges', rule: noNgOnChangesRule },
  { id: 'no-ngdocheck', hook: 'ngDoCheck', rule: noNgDoCheckRule },
  { id: 'no-ngaftercontentinit', hook: 'ngAfterContentInit', rule: noNgAfterContentInitRule },
  { id: 'no-ngaftercontentchecked', hook: 'ngAfterContentChecked', rule: noNgAfterContentCheckedRule },
  { id: 'no-ngafterviewinit', hook: 'ngAfterViewInit', rule: noNgAfterViewInitRule },
  { id: 'no-ngafterviewchecked', hook: 'ngAfterViewChecked', rule: noNgAfterViewCheckedRule },
  { id: 'no-ngondestroy', hook: 'ngOnDestroy', rule: noNgOnDestroyRule },
] as const;

describe('RuleDefinitions: angular/correctness zoneless lifecycle hooks', () => {
  for (const { id, hook, rule } of HOOK_CASES) {
    it(`${id} flags ${hook}() in @Component and @Directive, ignores @Injectable`, () => {
      const compSrc = `@Component({ selector: 'a', template: '' }) export class A { ${hook}() {} }`;
      const compHits = runTsRule(rule, compSrc);
      expect(compHits).toHaveLength(1);
      expect(compHits[0]!.ruleId).toBe(id);
      expect(compHits[0]!.suggestion).toBeTruthy();

      const dirSrc = `@Directive({ selector: '[a]' }) export class D { ${hook}() {} }`;
      expect(runTsRule(rule, dirSrc)).toHaveLength(1);

      const svcSrc = `@Injectable() export class S { ${hook}() {} }`;
      expect(runTsRule(rule, svcSrc)).toEqual([]);
    });
  }
});
