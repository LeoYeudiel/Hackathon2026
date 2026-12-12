import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UsersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should start empty and load users from backend GET /api/users', () => {
    expect(service.users().length).toBe(0);

    service.loadUsersFromBackend().subscribe((users) => {
      expect(users.length).toBe(2);
      expect(users[0].email).toBe('admin@finops.aws');
      expect(users[0].phone).toBe('+52 55 1111 2222');
      expect(service.isSyncedWithBackend()).toBeTrue();
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/users`);
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 101,
        cognitoSub: 'sub-101',
        email: 'admin@finops.aws',
        fullName: 'Admin Cloud',
        phone: '+52 55 1111 2222',
        role: 'ADMIN',
        active: true,
        createdAt: '2026-12-12T10:00:00Z',
        updatedAt: '2026-12-12T10:00:00Z',
      },
      {
        id: 102,
        cognitoSub: 'sub-102',
        email: 'analyst@finops.aws',
        fullName: 'Analista FinOps',
        phone: null,
        role: 'USER',
        active: true,
        createdAt: '2026-12-12T11:00:00Z',
        updatedAt: '2026-12-12T11:00:00Z',
      },
    ]);
  });

  it('should create, edit, toggle status, and delete a user against backend endpoints', () => {
    let createdId = 0;

    service
      .createUser({
        fullName: 'Prueba Usuario',
        email: 'prueba@hackathon.aws',
        role: 'USER',
        phone: '+52 55 1234 5678',
        active: true,
      })
      .subscribe((created) => {
        createdId = created.id;
        expect(created.fullName).toBe('Prueba Usuario');
        expect(service.users().length).toBe(1);
      });

    const createReq = httpMock.expectOne(`${environment.apiUrl}/users`);
    expect(createReq.request.method).toBe('POST');
    createReq.flush({
      id: 201,
      cognitoSub: 'managed-201',
      email: 'prueba@hackathon.aws',
      fullName: 'Prueba Usuario',
      phone: '+52 55 1234 5678',
      role: 'USER',
      active: true,
      createdAt: '2026-12-12T12:00:00Z',
      updatedAt: '2026-12-12T12:00:00Z',
    });

    service
      .updateUser(createdId, {
        fullName: 'Prueba Editada',
        email: 'prueba@hackathon.aws',
        role: 'ADMIN',
        phone: '+52 55 9999 8888',
        active: true,
      })
      .subscribe((updated) => {
        expect(updated.fullName).toBe('Prueba Editada');
        expect(updated.role).toBe('ADMIN');
      });

    const updateReq = httpMock.expectOne(`${environment.apiUrl}/users/${createdId}`);
    expect(updateReq.request.method).toBe('PUT');
    updateReq.flush({
      id: 201,
      cognitoSub: 'managed-201',
      email: 'prueba@hackathon.aws',
      fullName: 'Prueba Editada',
      phone: '+52 55 9999 8888',
      role: 'ADMIN',
      active: true,
      createdAt: '2026-12-12T12:00:00Z',
      updatedAt: '2026-12-12T12:05:00Z',
    });

    const target = service.users()[0];
    service.toggleStatus(target).subscribe((toggled) => {
      expect(toggled.active).toBeFalse();
    });

    const statusReq = httpMock.expectOne(`${environment.apiUrl}/users/${createdId}/status`);
    expect(statusReq.request.method).toBe('PATCH');
    expect(statusReq.request.body).toEqual({ active: false });
    statusReq.flush({
      id: 201,
      cognitoSub: 'managed-201',
      email: 'prueba@hackathon.aws',
      fullName: 'Prueba Editada',
      phone: '+52 55 9999 8888',
      role: 'ADMIN',
      active: false,
      createdAt: '2026-12-12T12:00:00Z',
      updatedAt: '2026-12-12T12:06:00Z',
    });

    service.deleteUser(createdId).subscribe(() => {
      expect(service.users().length).toBe(0);
    });

    const delReq = httpMock.expectOne(`${environment.apiUrl}/users/${createdId}`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
  });
});
