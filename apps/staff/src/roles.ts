import type { Role } from '@restaurant-os/shared/constants';
import { C, onTheme } from './theme';

export const ROLE_COLOR = {} as Record<Role, string>;
onTheme(() => Object.assign(ROLE_COLOR, { admin: C.magenta, manager: C.violet, reception: C.cyan, waiter: C.amber, kitchen: C.mint }));
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', manager: 'Manager', reception: 'Reception', waiter: 'Waiter', kitchen: 'Kitchen' };
