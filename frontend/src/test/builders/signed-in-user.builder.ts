import { SignedInUser } from '@kernel/auth/models/signed-in-user.model';

export function aSignedInUser(overrides: Partial<SignedInUser> = {}): SignedInUser {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'owner@example.com',
    displayName: 'Owner',
    ...overrides,
  };
}
