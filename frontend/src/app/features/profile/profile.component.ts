import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { AccentPickerComponent } from '../../shared/components/accent-picker/accent-picker.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ThemeToggleComponent, AccentPickerComponent],
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  private readonly fb = inject(FormBuilder);
  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);

  readonly savedMessage = signal<string | null>(null);
  readonly submitted = signal(false);

  readonly userInitials = computed(() => {
    const fullName = this.authService.currentUser()?.fullName ?? 'Usuario';
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'U';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });

  readonly form = this.fb.nonNullable.group({
    fullName: [
      this.authService.currentUser()?.fullName ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(120)],
    ],
    phone: [
      this.authService.currentUser()?.phone ?? '',
      [Validators.required, Validators.minLength(7)],
    ],
    department: [
      this.authService.currentUser()?.department ?? 'Ingeniería Cloud',
      [Validators.required],
    ],
    currency: [this.authService.currentUser()?.currency ?? ('MXN' as const), [Validators.required]],
    bio: [this.authService.currentUser()?.bio ?? '', [Validators.maxLength(250)]],
  });

  hasError(field: 'fullName' | 'phone' | 'department'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  saveProfile(): void {
    this.submitted.set(true);
    this.savedMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.authService.updateProfile({
      fullName: raw.fullName.trim(),
      phone: raw.phone.trim(),
      department: raw.department.trim(),
      currency: raw.currency,
      bio: raw.bio.trim(),
    });
    this.savedMessage.set('Tu perfil se actualizó correctamente.');
  }

  logout(): void {
    this.authService.logout();
    void this.router.navigate(['/auth/login']);
  }
}
