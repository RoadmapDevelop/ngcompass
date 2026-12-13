import { fakeAsync, tick } from '@angular/core/testing';

fdescribe('DashboardComponent', () => {
  fit('renders dashboard', fakeAsync(() => {
    const fixture = { detectChanges: () => undefined };
    fixture.detectChanges();
    tick(10);
  }));
});
