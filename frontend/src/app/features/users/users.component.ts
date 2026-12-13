import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ManagedUser, UserRole } from './models/user.model';
import { UsersService } from './services/users.service';
import { I18nService } from '../../core/services/i18n.service';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './users.component.html',
})
export class UsersComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly usersService = inject(UsersService);
  private readonly i18n = inject(I18nService);

  readonly searchTerm = signal('');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly roleFilter = signal<'all' | UserRole>('all');

  readonly modalOpen = signal(false);
  readonly editingUser = signal<ManagedUser | null>(null);
  readonly deletingUser = signal<ManagedUser | null>(null);
  readonly formSubmitted = signal(false);
  readonly feedbackMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly users = this.usersService.users;

  readonly totalCount = computed(() => this.users().length);
  readonly activeCount = computed(() => this.users().filter((u) => u.active).length);
  readonly inactiveCount = computed(() => this.users().filter((u) => !u.active).length);
  readonly adminCount = computed(() => this.users().filter((u) => u.role === 'ADMIN').length);

  readonly filteredUsers = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const status = this.statusFilter();
    const role = this.roleFilter();

    return this.users().filter((user) => {
      const matchesQuery =
        !query ||
        user.fullName.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.phone.toLowerCase().includes(query);

      const matchesStatus =
        status === 'all' ||
        (status === 'active' && user.active) ||
        (status === 'inactive' && !user.active);

      const matchesRole = role === 'all' || user.role === role;

      return matchesQuery && matchesStatus && matchesRole;
    });
  });

  readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['USER' as UserRole, [Validators.required]],
    phone: ['', [Validators.maxLength(30)]],
    active: [true],
  });

  ngOnInit(): void {
    this.refreshFromBackend();
  }

  refreshFromBackend(): void {
    this.errorMessage.set(null);
    this.usersService.loadUsersFromBackend().subscribe();
  }

  onSearchChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchTerm.set(value);
  }

  onStatusFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'all' | 'active' | 'inactive';
    this.statusFilter.set(value);
  }

  onRoleFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'all' | UserRole;
    this.roleFilter.set(value);
  }

  openCreateModal(): void {
    this.editingUser.set(null);
    this.formSubmitted.set(false);
    this.errorMessage.set(null);
    this.userForm.reset({
      fullName: '',
      email: '',
      role: 'USER',
      phone: '',
      active: true,
    });
    this.modalOpen.set(true);
  }

  openEditModal(user: ManagedUser): void {
    this.editingUser.set(user);
    this.formSubmitted.set(false);
    this.errorMessage.set(null);
    this.userForm.reset({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      phone: user.phone,
      active: user.active,
    });
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
    this.editingUser.set(null);
  }

  hasFieldError(field: 'fullName' | 'email' | 'phone'): boolean {
    const control = this.userForm.controls[field];
    return control.invalid && (control.touched || this.formSubmitted());
  }

  saveUser(): void {
    this.formSubmitted.set(true);
    this.errorMessage.set(null);
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const raw = this.userForm.getRawValue();
    const payload = {
      fullName: raw.fullName.trim(),
      email: raw.email.trim(),
      role: raw.role,
      phone: raw.phone.trim(),
      active: raw.active,
    };

    const current = this.editingUser();
    if (current) {
      this.usersService.updateUser(current.id, payload).subscribe({
        next: (updated) => {
          this.showFeedback(this.i18n.t('users.fbUpdated', { name: updated.fullName }));
          this.closeModal();
        },
        error: (err) => this.handleApiError(err, this.i18n.t('users.errUpdate')),
      });
    } else {
      this.usersService.createUser(payload).subscribe({
        next: (created) => {
          this.showFeedback(this.i18n.t('users.fbCreated', { name: created.fullName }));
          this.closeModal();
        },
        error: (err) => this.handleApiError(err, this.i18n.t('users.errCreate')),
      });
    }
  }

  toggleUserStatus(user: ManagedUser): void {
    this.errorMessage.set(null);
    this.usersService.toggleStatus(user).subscribe({
      next: (updated) => {
        const stateLabel = (
          updated.active ? this.i18n.t('users.statusEnabled') : this.i18n.t('users.statusDisabled')
        ).toLowerCase();
        this.showFeedback(
          this.i18n.t('users.fbStatusChanged', { name: updated.fullName, state: stateLabel }),
        );
      },
      error: (err) => this.handleApiError(err, this.i18n.t('users.errStatus')),
    });
  }

  askDelete(user: ManagedUser): void {
    this.deletingUser.set(user);
  }

  cancelDelete(): void {
    this.deletingUser.set(null);
  }

  confirmDelete(): void {
    const target = this.deletingUser();
    if (!target) {
      return;
    }
    this.errorMessage.set(null);
    this.usersService.deleteUser(target.id).subscribe({
      next: () => {
        this.deletingUser.set(null);
        this.showFeedback(this.i18n.t('users.fbDeleted', { name: target.fullName }));
      },
      error: (err) => {
        this.deletingUser.set(null);
        this.handleApiError(err, this.i18n.t('users.errDelete'));
      },
    });
  }

  exportExcel(): void {
    const list = this.filteredUsers();
    if (list.length === 0) {
      this.showFeedback(this.i18n.t('users.fbNoExport'));
      return;
    }
    this.usersService.exportToExcel(list);
    this.showFeedback(this.i18n.t('users.fbExported', { count: list.length }));
  }

  getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'U';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  private showFeedback(message: string): void {
    this.feedbackMessage.set(message);
  }

  private handleApiError(err: { error?: { detail?: string } }, fallback: string): void {
    this.errorMessage.set(err?.error?.detail || fallback);
  }
}
