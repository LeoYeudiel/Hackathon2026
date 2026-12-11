import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ManagedUser, UserRole } from './models/user.model';
import { UsersService } from './services/users.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './users.component.html',
})
export class UsersComponent {
  private readonly fb = inject(FormBuilder);
  private readonly usersService = inject(UsersService);

  readonly searchTerm = signal('');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly roleFilter = signal<'all' | UserRole>('all');

  readonly modalOpen = signal(false);
  readonly editingUser = signal<ManagedUser | null>(null);
  readonly deletingUser = signal<ManagedUser | null>(null);
  readonly formSubmitted = signal(false);
  readonly feedbackMessage = signal<string | null>(null);

  readonly departments = [
    'Ingeniería Cloud',
    'Finanzas',
    'Producto',
    'Seguridad',
    'Operaciones',
    'Arquitectura',
    'Datos & BI',
    'Soporte',
    'Marketing',
  ];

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
        user.department.toLowerCase().includes(query);

      const matchesStatus =
        status === 'all' ||
        (status === 'active' && user.active) ||
        (status === 'inactive' && !user.active);

      const matchesRole = role === 'all' || user.role === role;

      return matchesQuery && matchesStatus && matchesRole;
    });
  });

  readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['USER' as UserRole, [Validators.required]],
    department: ['Ingeniería Cloud', [Validators.required]],
    phone: ['', [Validators.required, Validators.minLength(7)]],
    active: [true],
  });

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
    this.userForm.reset({
      fullName: '',
      email: '',
      role: 'USER',
      department: 'Ingeniería Cloud',
      phone: '',
      active: true,
    });
    this.modalOpen.set(true);
  }

  openEditModal(user: ManagedUser): void {
    this.editingUser.set(user);
    this.formSubmitted.set(false);
    this.userForm.reset({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      department: user.department,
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
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const raw = this.userForm.getRawValue();
    const payload = {
      ...raw,
      fullName: raw.fullName.trim(),
      email: raw.email.trim(),
      phone: raw.phone.trim(),
    };

    const current = this.editingUser();
    if (current) {
      this.usersService.updateUser(current.id, payload);
      this.showFeedback(`Usuario "${payload.fullName}" actualizado correctamente.`);
    } else {
      this.usersService.createUser(payload);
      this.showFeedback(`Usuario "${payload.fullName}" creado correctamente.`);
    }

    this.closeModal();
  }

  toggleUserStatus(user: ManagedUser): void {
    const updated = this.usersService.toggleStatus(user.id);
    if (updated) {
      const stateLabel = updated.active ? 'habilitado' : 'deshabilitado';
      this.showFeedback(`Usuario "${updated.fullName}" ${stateLabel}.`);
    }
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
    this.usersService.deleteUser(target.id);
    this.deletingUser.set(null);
    this.showFeedback(`Usuario "${target.fullName}" eliminado del listado.`);
  }

  exportExcel(): void {
    const list = this.filteredUsers();
    if (list.length === 0) {
      this.showFeedback('No hay usuarios visibles para exportar.');
      return;
    }
    this.usersService.exportToExcel(list);
    this.showFeedback(`Se exportaron ${list.length} usuarios a Excel (.xlsx).`);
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
}
