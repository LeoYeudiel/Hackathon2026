import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AccentPickerComponent } from '../../../shared/components/accent-picker/accent-picker.component';
import { LocaleCurrencyControlsComponent } from '../../../shared/components/locale-currency-controls/locale-currency-controls.component';
import { ThemeToggleComponent } from '../../../shared/components/theme-toggle/theme-toggle.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    ThemeToggleComponent,
    AccentPickerComponent,
    LocaleCurrencyControlsComponent,
    TranslatePipe,
  ],
  templateUrl: './auth-layout.component.html',
})
export class AuthLayoutComponent {
  readonly currentYear = new Date().getFullYear();
}
