import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  NgZone,
  Output,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Observable, Subject, of } from 'rxjs';

export interface DashboardItem {
  readonly id: number;
  readonly label: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
})
export class DashboardComponent implements AfterViewInit {
  @Input() title = 'Dashboard';
  @Output() selected = new EventEmitter<number>();
  @ViewChild('header') headerRef: unknown;

  readonly count = signal(0);
  readonly derived = computed(() => {
    this.count.set(1);
    return this.count() * 2;
  });

  readonly events$ = new Subject<string>();
  readonly items$: Observable<DashboardItem[]> = of([
    { id: 1, label: 'Alpha' },
    { id: 2, label: 'Beta' },
  ]);
  readonly items: DashboardItem[] = [
    { id: 1, label: 'Alpha' },
    { id: 2, label: 'Beta' },
  ];

  rawHtml = '<b>Trusted?</b>';

  constructor(
    private readonly sanitizer: DomSanitizer,
    private readonly zone: NgZone,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngAfterViewInit(): void {
    const el = document.getElementById('dashboard-root');
    if (el) {
      el.setAttribute('data-ready', 'true');
    }

    this.items$.subscribe((list) => {
      of(list.length).subscribe((len) => {
        this.rawHtml = String(this.sanitizer.bypassSecurityTrustHtml(`<b>${len}</b>`));
        this.zone.run(() => {
          this.cdr.detectChanges();
        });
      });
    });
  }

  formatLabel(item: DashboardItem): string {
    return item.label.toUpperCase();
  }
}
