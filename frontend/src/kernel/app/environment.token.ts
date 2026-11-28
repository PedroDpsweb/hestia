import { InjectionToken } from '@angular/core';
import { Environment } from './models/environment.model';

export const ENVIRONMENT = new InjectionToken<Environment>('ENVIRONMENT');
