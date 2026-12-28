import { inject } from '@angular/core';
import { Route, Router, Routes } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { unsavedChangesGuard } from './features/cards/unsaved-changes.guard';
import { authGuard, mfaPendingGuard } from './core/auth/auth.guard';
import { mfaLeaveGuard } from './features/auth/mfa/mfa-leave.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';
import { PublicLayoutComponent } from './core/layout/public-layout/public-layout.component';

/** Open to guests; the shell is the one of the visitor. */
const play: Route = {
  path: ':slug/play',
  loadComponent: () => import('./features/play/play.component').then((m) => m.PlayComponent),
  data: { titleKey: 'play.title' },
};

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
      {
        path: 'collections/new',
        // Superadmin, or an account below its collection limit (spec §11).
        canActivate: [
          async () => {
            // Fresh counts: a limit may have been raised since sign-in (review F1).
            const auth = inject(AuthService);
            const router = inject(Router);
            await auth.refreshUser();
            const user = auth.user();
            const allowed = !!user?.is_superuser || (user?.owned_collections ?? 0) < (user?.max_collections ?? 0);
            return allowed || router.parseUrl('/collections');
          },
        ],
        loadComponent: () =>
          import('./features/collections/collection-create.component').then((m) => m.CollectionCreateComponent),
        data: { titleKey: 'collections.add' },
      },
      {
        path: 'admin/accounts',
        canActivate: [() => !!inject(AuthService).user()?.is_superuser || inject(Router).parseUrl('/collections')],
        loadComponent: () => import('./features/admin/accounts.component').then((m) => m.AccountsComponent),
        data: { titleKey: 'admin.accounts_title' },
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile.component').then((m) => m.ProfileComponent),
        data: { titleKey: 'chrome.user.profile' },
      },
      {
        path: 'c/:slug',
        loadComponent: () =>
          import('./features/collections/collection-shell.component').then((m) => m.CollectionShellComponent),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () => import('./features/cards/card-list.component').then((m) => m.CardListComponent),
            data: { titleKey: 'collection.tab_cards' },
          },
          {
            path: 'cards/new',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./features/cards/card-editor.component').then((m) => m.CardEditorComponent),
            data: { titleKey: 'cards.add' },
          },
          {
            path: 'cards/:code',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./features/cards/card-editor.component').then((m) => m.CardEditorComponent),
            data: { titleKey: 'collection.tab_cards', titleParam: 'code' },
          },
          {
            path: 'log',
            loadComponent: () => import('./features/log/change-log.component').then((m) => m.ChangeLogComponent),
            data: { titleKey: 'collection.tab_log' },
          },
          {
            path: 'settings',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent),
            data: { titleKey: 'collection.tab_settings' },
          },
        ],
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
      {
        path: 'register',
        data: { titleKey: 'account.register_title' },
        loadComponent: () => import('./features/auth/account/register.component').then((m) => m.RegisterComponent),
      },
      {
        path: 'forgot-password',
        data: { titleKey: 'account.forgot_title' },
        loadComponent: () =>
          import('./features/auth/account/forgot-password.component').then((m) => m.ForgotPasswordComponent),
      },
      {
        // Links in the mails carry the user's language: /<lang>/confirm/<key>
        path: ':lang/confirm/:key',
        data: { titleKey: 'account.confirm_title' },
        loadComponent: () =>
          import('./features/auth/account/confirm-email.component').then((m) => m.ConfirmEmailComponent),
      },
      {
        path: ':lang/reset/:key',
        data: { titleKey: 'account.reset_title' },
        loadComponent: () =>
          import('./features/auth/account/reset-password.component').then((m) => m.ResetPasswordComponent),
      },
    ],
  },

  // After the others: `/c/play` is the collection called « play ».
  {
    path: '',
    canMatch: [() => inject(AuthService).isAuthenticated()],
    component: MainLayoutComponent,
    children: [play],
  },
  { path: '', component: PublicLayoutComponent, children: [play] },
  // The first address of the games: links were given with it.
  { path: 'play/:slug', redirectTo: ':slug/play' },

  { path: '**', redirectTo: '' },
];
