import { Component } from '@angular/core';
import { Observable } from 'rxjs';

declare const stream$: Observable<number>;

@Component({ selector: 'app-leaky', template: '' })
export class LeakyComponent {
  ngOnInit(): void {
    stream$.subscribe(() => {});
  }
}
