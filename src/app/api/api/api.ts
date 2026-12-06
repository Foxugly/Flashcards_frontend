export * from './auth.service';
import { AuthService } from './auth.service';
export * from './auth.serviceInterface';
export * from './collections.service';
import { CollectionsService } from './collections.service';
export * from './collections.serviceInterface';
export const APIS = [AuthService, CollectionsService];
