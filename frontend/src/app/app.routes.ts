import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { AuthLayoutComponent } from './features/auth/layout/auth-layout.component';
import { AppLayoutComponent } from './features/dashboard/layout/app-layout.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'auth/login',
    pathMatch: 'full',
  },
  {
    path: 'auth',
    component: AuthLayoutComponent,
    children: [
      {
        path: '',
        redirectTo: 'login',
        pathMatch: 'full',
      },
      {
        path: 'login',
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
        title: 'Iniciar sesión | Hackathon AWS',
      },
      {
        path: 'register',
        loadComponent: () =>
          import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
        title: 'Crear cuenta | Hackathon AWS',
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
        title: 'Recuperar contraseña | Hackathon AWS',
      },
    ],
  },
  {
    path: 'app',
    component: AppLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'users',
        pathMatch: 'full',
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
        title: 'Usuarios | Hackathon AWS',
      },
      {
        path: 'finance',
        loadComponent: () =>
          import('./features/finance/finance-dashboard.component').then(
            (m) => m.FinanceDashboardComponent,
          ),
        title: 'Estadísticas Financieras | Hackathon AWS',
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
        title: 'Mi Perfil | Hackathon AWS',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'auth/login',
  },
];
