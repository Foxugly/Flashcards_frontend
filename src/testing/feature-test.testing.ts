import { EnvironmentProviders, Provider } from '@angular/core';
import { Routes } from '@angular/router';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';

import { provideApi } from '../app/api';
import { authTestProviders } from '../app/features/auth/auth-test-setup.testing';

export const API = 'http://api.test';

/** Router + HTTP testing + real fr catalog + generated client on API. */
export function featureTestProviders(routes: Routes = []): (Provider | EnvironmentProviders)[] {
  return [
    ...authTestProviders(routes),
    provideApi({ basePath: API, withCredentials: false }),
    MessageService,
    ConfirmationService,
  ];
}
