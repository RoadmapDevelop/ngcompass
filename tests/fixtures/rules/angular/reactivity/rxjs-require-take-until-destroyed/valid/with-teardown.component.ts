import { Component } from '@angular/core';
import { Observable } from 'rxjs';

declare function takeUntilDestroyed(ref?: unknown): unknown;
declare const stream$: Observable<number>;

@Component({ selector: 'app-safe', template: '' })
export class SafeComponent {
  ngOnInit(): void {
    stream$.pipe(takeUntilDestroyed()).subscribe(() => {});
  }
}
