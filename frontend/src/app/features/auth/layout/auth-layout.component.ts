import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeToggleComponent } from '../../../shared/components/theme-toggle/theme-toggle.component';
import { AccentPickerComponent } from '../../../shared/components/accent-picker/accent-picker.component';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, ThemeToggleComponent, AccentPickerComponent],
  templateUrl: './auth-layout.component.html',
})
export class AuthLayoutComponent {
  readonly currentYear = new Date().getFullYear();
}
