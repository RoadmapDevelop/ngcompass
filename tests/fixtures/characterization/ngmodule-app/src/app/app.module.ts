import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LegacyComponent } from './legacy.component';

@NgModule({
  imports: [CommonModule],
  declarations: [LegacyComponent],
  exports: [LegacyComponent],
})
export class AppModule {}
