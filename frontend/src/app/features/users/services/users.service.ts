import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, tap } from 'rxjs';
import * as XLSX from 'xlsx';
import { environment } from '../../../../environments/environment';
import { AuthSessionStore } from '../../../core/services/auth-session.store';
import { ManagedUser, UserPayload, UserRole } from '../models/user.model';

interface BackendUserResponse {
  id: number;
  cognitoSub: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  role: UserRole;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly usersSignal = signal<ManagedUser[]>([]);
  private lastSessionUserId: string | null = this.sessionStore.currentUser()?.id ?? null;

  readonly users = this.usersSignal.asReadonly();
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly isSyncedWithBackend = signal(false);
  readonly syncNotice = signal<string | null>(null);

  constructor() {
    effect(() => {
      const activeUserId = this.sessionStore.currentUser()?.id ?? null;
      if (activeUserId !== this.lastSessionUserId) {
        this.lastSessionUserId = activeUserId;
        this.resetState();
      }
    });
  }

  resetState(): void {
    this.usersSignal.set([]);
    this.isLoading.set(false);
    this.isSaving.set(false);
    this.isSyncedWithBackend.set(false);
    this.syncNotice.set(null);
  }

  loadUsersFromBackend(): Observable<ManagedUser[]> {
    this.isLoading.set(true);
    this.syncNotice.set(null);

    return this.http.get<BackendUserResponse[]>(`${environment.apiUrl}/users`).pipe(
      map((rows) => rows.map((u) => this.mapBackendUser(u))),
      tap((mapped) => {
        this.usersSignal.set(mapped);
        this.isSyncedWithBackend.set(true);
        this.syncNotice.set(null);
      }),
      catchError((err: { status?: number }) => {
        this.isSyncedWithBackend.set(false);
        this.usersSignal.set([]);
        if (err?.status === 401 || err?.status === 403) {
          this.syncNotice.set(
            'Inicia sesión con AWS Cognito y rol ADMIN para consultar y gestionar los usuarios en la base de datos.',
          );
        } else {
          this.syncNotice.set(
            'No se pudo conectar con el backend para obtener los usuarios.',
          );
        }
        return of([]);
      }),
      finalize(() => this.isLoading.set(false)),
    );
  }

  createUser(payload: UserPayload): Observable<ManagedUser> {
    this.isSaving.set(true);
    return this.http
      .post<BackendUserResponse>(`${environment.apiUrl}/users`, payload)
      .pipe(
        map((u) => this.mapBackendUser(u)),
        tap((created) => {
          this.usersSignal.update((list) => [created, ...list]);
          this.isSyncedWithBackend.set(true);
        }),
        finalize(() => this.isSaving.set(false)),
      );
  }

  updateUser(id: number, payload: UserPayload): Observable<ManagedUser> {
    this.isSaving.set(true);
    return this.http
      .put<BackendUserResponse>(`${environment.apiUrl}/users/${id}`, payload)
      .pipe(
        map((u) => this.mapBackendUser(u)),
        tap((updated) => {
          this.usersSignal.update((list) =>
            list.map((user) => (user.id === id ? updated : user)),
          );
          this.isSyncedWithBackend.set(true);
        }),
        finalize(() => this.isSaving.set(false)),
      );
  }

  toggleStatus(user: ManagedUser): Observable<ManagedUser> {
    this.isSaving.set(true);
    return this.http
      .patch<BackendUserResponse>(`${environment.apiUrl}/users/${user.id}/status`, {
        active: !user.active,
      })
      .pipe(
        map((u) => this.mapBackendUser(u)),
        tap((updated) => {
          this.usersSignal.update((list) =>
            list.map((item) => (item.id === user.id ? updated : item)),
          );
        }),
        finalize(() => this.isSaving.set(false)),
      );
  }

  deleteUser(id: number): Observable<void> {
    this.isSaving.set(true);
    return this.http.delete<void>(`${environment.apiUrl}/users/${id}`).pipe(
      tap(() => {
        this.usersSignal.update((list) => list.filter((user) => user.id !== id));
      }),
      finalize(() => this.isSaving.set(false)),
    );
  }

  exportToExcel(rows: ManagedUser[]): void {
    const data = rows.map((user) => ({
      ID: user.id,
      'Nombre completo': user.fullName,
      'Correo electrónico': user.email,
      Rol: user.role,
      Teléfono: user.phone || '—',
      Estado: user.active ? 'Habilitado' : 'Deshabilitado',
      'Fecha de registro': user.createdAt,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 30 },
      { wch: 10 },
      { wch: 18 },
      { wch: 14 },
      { wch: 16 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Usuarios');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `usuarios-hackathon-${dateStamp}.xlsx`);
  }

  private mapBackendUser(u: BackendUserResponse): ManagedUser {
    return {
      id: u.id,
      fullName: u.fullName?.trim() || u.email,
      email: u.email,
      role: u.role === 'ADMIN' ? 'ADMIN' : 'USER',
      phone: u.phone?.trim() ?? '',
      active: Boolean(u.active),
      createdAt: u.createdAt ? u.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
    };
  }
}
