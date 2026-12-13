import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-clean',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (title()) {
      <h1>{{ title() }}</h1>
    }
  `,
})
export class CleanComponent {
  readonly title = input<string>('Hello');
}
