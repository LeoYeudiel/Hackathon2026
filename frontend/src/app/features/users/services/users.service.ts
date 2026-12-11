import { Injectable, signal } from '@angular/core';
import * as XLSX from 'xlsx';
import { ManagedUser, UserPayload } from '../models/user.model';

const INITIAL_USERS: ManagedUser[] = [
  {
    id: 1,
    fullName: 'Sofía Mendoza',
    email: 'sofia.mendoza@hackathon.aws',
    role: 'ADMIN',
    department: 'Ingeniería Cloud',
    phone: '+52 55 3102 4410',
    active: true,
    createdAt: '2026-01-12',
  },
  {
    id: 2,
    fullName: 'Carlos Ramírez',
    email: 'carlos.ramirez@hackathon.aws',
    role: 'USER',
    department: 'Finanzas',
    phone: '+52 55 4891 1205',
    active: true,
    createdAt: '2026-01-25',
  },
  {
    id: 3,
    fullName: 'Valeria Torres',
    email: 'valeria.torres@hackathon.aws',
    role: 'ADMIN',
    department: 'Seguridad',
    phone: '+52 33 2190 7784',
    active: true,
    createdAt: '2026-02-04',
  },
  {
    id: 4,
    fullName: 'Diego Navarro',
    email: 'diego.navarro@hackathon.aws',
    role: 'USER',
    department: 'Producto',
    phone: '+52 81 3045 9921',
    active: true,
    createdAt: '2026-02-18',
  },
  {
    id: 5,
    fullName: 'Mariana Castillo',
    email: 'mariana.castillo@hackathon.aws',
    role: 'USER',
    department: 'Operaciones',
    phone: '+52 55 6120 3380',
    active: false,
    createdAt: '2026-03-03',
  },
  {
    id: 6,
    fullName: 'Alejandro Vega',
    email: 'alejandro.vega@hackathon.aws',
    role: 'USER',
    department: 'Datos & BI',
    phone: '+52 55 7741 5502',
    active: true,
    createdAt: '2026-03-19',
  },
  {
    id: 7,
    fullName: 'Fernanda Ríos',
    email: 'fernanda.rios@hackathon.aws',
    role: 'ADMIN',
    department: 'Arquitectura',
    phone: '+52 33 4419 6820',
    active: true,
    createdAt: '2026-04-07',
  },
  {
    id: 8,
    fullName: 'Luis Herrera',
    email: 'luis.herrera@hackathon.aws',
    role: 'USER',
    department: 'Soporte',
    phone: '+52 55 8832 1044',
    active: false,
    createdAt: '2026-04-22',
  },
  {
    id: 9,
    fullName: 'Camila Paredes',
    email: 'camila.paredes@hackathon.aws',
    role: 'USER',
    department: 'Marketing',
    phone: '+52 81 5510 2930',
    active: true,
    createdAt: '2026-05-11',
  },
  {
    id: 10,
    fullName: 'Jorge Morales',
    email: 'jorge.morales@hackathon.aws',
    role: 'USER',
    department: 'Finanzas',
    phone: '+52 55 9012 4871',
    active: true,
    createdAt: '2026-05-29',
  },
  {
    id: 11,
    fullName: 'Elena Salazar',
    email: 'elena.salazar@hackathon.aws',
    role: 'USER',
    department: 'Ingeniería Cloud',
    phone: '+52 33 6621 0492',
    active: false,
    createdAt: '2026-06-14',
  },
  {
    id: 12,
    fullName: 'Mateo Domínguez',
    email: 'mateo.dominguez@hackathon.aws',
    role: 'USER',
    department: 'Producto',
    phone: '+52 55 2478 9135',
    active: true,
    createdAt: '2026-07-02',
  },
];

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly usersSignal = signal<ManagedUser[]>(INITIAL_USERS);
  readonly users = this.usersSignal.asReadonly();

  createUser(payload: UserPayload): ManagedUser {
    const current = this.usersSignal();
    const nextId = current.length > 0 ? Math.max(...current.map((u) => u.id)) + 1 : 1;
    const newUser: ManagedUser = {
      ...payload,
      id: nextId,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.usersSignal.update((list) => [newUser, ...list]);
    return newUser;
  }

  updateUser(id: number, payload: UserPayload): void {
    this.usersSignal.update((list) =>
      list.map((user) => (user.id === id ? { ...user, ...payload } : user)),
    );
  }

  toggleStatus(id: number): ManagedUser | undefined {
    let updated: ManagedUser | undefined;
    this.usersSignal.update((list) =>
      list.map((user) => {
        if (user.id !== id) {
          return user;
        }
        updated = { ...user, active: !user.active };
        return updated;
      }),
    );
    return updated;
  }

  deleteUser(id: number): void {
    this.usersSignal.update((list) => list.filter((user) => user.id !== id));
  }

  exportToExcel(rows: ManagedUser[]): void {
    const data = rows.map((user) => ({
      ID: user.id,
      'Nombre completo': user.fullName,
      'Correo electrónico': user.email,
      Rol: user.role,
      Departamento: user.department,
      Teléfono: user.phone,
      Estado: user.active ? 'Habilitado' : 'Deshabilitado',
      'Fecha de registro': user.createdAt,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 30 },
      { wch: 10 },
      { wch: 20 },
      { wch: 18 },
      { wch: 14 },
      { wch: 16 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Usuarios');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `usuarios-hackathon-${dateStamp}.xlsx`);
  }
}
