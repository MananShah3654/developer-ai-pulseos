import type {
  AgentRun,
  Approval,
  ApprovalStatus,
  AuditLogEntry,
  TenantContext,
} from '@pulseos/domain';
import type { Firestore } from 'firebase-admin/firestore';

import type {
  AgentRunRepository,
  AiRepositories,
  ApprovalRepository,
  AuditLogRepository,
} from '../repositories/ai-ports';
import { agentRunConverter, approvalConverter, auditLogEntryConverter } from './ai-converters';
import { AI_COLLECTIONS, getFirestoreDb } from './firestore-client';
import { FirestoreTenantStore } from './firestore-work-repositories';

/** Firestore AI orchestration repositories (§25, §23, §24). Same isolation guarantees as `firestore-work-repositories.ts`. */

export class FirestoreAgentRunRepository
  extends FirestoreTenantStore<AgentRun>
  implements AgentRunRepository
{
  constructor(db: Firestore) {
    super(db, AI_COLLECTIONS.agentRuns, agentRunConverter, 'agentRun');
  }

  async listByOrganization(ctx: TenantContext, limit = 20): Promise<readonly AgentRun[]> {
    return this.runQuery(this.scoped(ctx).orderBy('createdAt', 'desc').limit(limit));
  }
}

export class FirestoreApprovalRepository
  extends FirestoreTenantStore<Approval>
  implements ApprovalRepository
{
  constructor(db: Firestore) {
    super(db, AI_COLLECTIONS.approvals, approvalConverter, 'approval');
  }

  async listByOrganization(
    ctx: TenantContext,
    status?: ApprovalStatus,
  ): Promise<readonly Approval[]> {
    let query = this.scoped(ctx).orderBy('requestedAt', 'desc');
    if (status !== undefined) query = query.where('status', '==', status);

    return this.runQuery(query);
  }
}

export class FirestoreAuditLogRepository
  extends FirestoreTenantStore<AuditLogEntry>
  implements AuditLogRepository
{
  constructor(db: Firestore) {
    super(db, AI_COLLECTIONS.auditLog, auditLogEntryConverter, 'auditLog');
  }

  async listByOrganization(ctx: TenantContext, limit = 50): Promise<readonly AuditLogEntry[]> {
    return this.runQuery(this.scoped(ctx).orderBy('timestamp', 'desc').limit(limit));
  }
}

export function createFirestoreAiRepositories(db: Firestore = getFirestoreDb()): AiRepositories {
  return {
    agentRuns: new FirestoreAgentRunRepository(db),
    approvals: new FirestoreApprovalRepository(db),
    auditLog: new FirestoreAuditLogRepository(db),
  };
}
