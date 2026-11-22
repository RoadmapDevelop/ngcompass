import { Component, OnInit } from '@angular/core';
import { of } from 'rxjs';
import { cycleA } from './cycle-a';

@Component({
  selector: 'app-legacy',
  templateUrl: './legacy.component.html',
})
export class LegacyComponent implements OnInit {
  items: string[] = [];

  ngOnInit(): void {
    of(['one', 'two']).subscribe((values) => {
      this.items = values;
    });
    cycleA(1);
  }
}
