import { TestBed } from '@angular/core/testing';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(UsersService);
  });

  it('should initialize with at least 10 mock users', () => {
    expect(service.users().length).toBeGreaterThanOrEqual(10);
  });

  it('should create, edit, toggle status, and delete a user', () => {
    const initialCount = service.users().length;

    const created = service.createUser({
      fullName: 'Prueba Usuario',
      email: 'prueba@hackathon.aws',
      role: 'USER',
      department: 'Producto',
      phone: '+52 55 1234 5678',
      active: true,
    });
    expect(service.users().length).toBe(initialCount + 1);

    service.updateUser(created.id, {
      fullName: 'Prueba Editada',
      email: 'prueba@hackathon.aws',
      role: 'ADMIN',
      department: 'Seguridad',
      phone: '+52 55 1234 5678',
      active: true,
    });
    expect(service.users().find((u) => u.id === created.id)?.fullName).toBe('Prueba Editada');

    const toggled = service.toggleStatus(created.id);
    expect(toggled?.active).toBeFalse();

    service.deleteUser(created.id);
    expect(service.users().length).toBe(initialCount);
  });
});
