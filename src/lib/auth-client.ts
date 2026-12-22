import { createAuthClient } from 'better-auth/react';

// 같은 오리진의 /api/auth 를 쓴다.
export const authClient = createAuthClient();
