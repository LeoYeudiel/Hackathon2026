import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { onboardingGuard } from './core/guards/onboarding.guard';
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
        title: 'Iniciar sesión | Radar de Fugas',
      },
      {
        path: 'register',
        loadComponent: () =>
          import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
        title: 'Crear cuenta | Radar de Fugas',
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
        title: 'Recuperar contraseña | Radar de Fugas',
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
        redirectTo: 'radar',
        pathMatch: 'full',
      },
      {
        path: 'onboarding',
        loadComponent: () =>
          import('./features/onboarding/onboarding.component').then(
            (m) => m.OnboardingComponent,
          ),
        title: 'Configuración Inicial | Radar FinOps',
      },
      {
        path: 'radar',
        canActivate: [onboardingGuard],
        loadComponent: () =>
          import('./features/radar/radar-dashboard.component').then(
            (m) => m.RadarDashboardComponent,
          ),
        title: 'Radar de Fugas Silenciosas | AWS',
      },
      {
        path: 'users',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
        title: 'Usuarios | Radar de Fugas',
      },
      {
        path: 'finance',
        canActivate: [onboardingGuard],
        loadComponent: () =>
          import('./features/finance/finance-dashboard.component').then(
            (m) => m.FinanceDashboardComponent,
          ),
        title: 'Presupuesto Cloud | Radar FinOps',
      },
      {
        path: 'glossary',
        loadComponent: () =>
          import('./features/glossary/glossary.component').then(
            (m) => m.GlossaryComponent,
          ),
        title: 'Glosario FinOps | Radar de Fugas',
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
        title: 'Mi Perfil | Radar de Fugas',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'auth/login',
  },
];
