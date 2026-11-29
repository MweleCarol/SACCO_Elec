-- Account changes that need a second administrator's approval: giving or
-- changing a staff role (including activating a new staff account), and
-- resetting someone's two-factor sign-in.
ALTER TYPE "ApprovalActionType" ADD VALUE 'USER_ROLE_CHANGE';
ALTER TYPE "ApprovalActionType" ADD VALUE 'USER_MFA_RESET';