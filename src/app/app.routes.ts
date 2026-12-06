import { Routes } from '@angular/router';
import { authGuard, mfaPendingGuard } from './core/auth/auth.guard';
import { mfaLeaveGuard } from './features/auth/mfa/mfa-leave.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';
import { PublicLayoutComponent } from './core/layout/public-layout/public-layout.component';

export const routes: Routes = [
  // Authenticated area (main-layout, topmenu mode="authenticated")
  {
    path: '',
    canActivate: [authGuard],
    component: MainLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'collections' },
      {
        path: 'collections',
        loadComponent: () =>
          import('./features/collections/collections-list.component').then((m) => m.CollectionsListComponent),
        data: { titleKey: 'collections.title' },
      },
    ],
  },

  // Public / auth area (public-layout, topmenu mode="public")
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      {
        path: 'login',
        data: { titleKey: 'login.title' },
        loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'mfa',
        canActivate: [mfaPendingGuard],
        canDeactivate: [mfaLeaveGuard],
        data: { titleKey: 'mfa.title' },
        loadComponent: () => import('./features/auth/mfa/mfa.component').then((m) => m.MfaComponent),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
