import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import { AuditLogEntity } from '../../database/entities/donor-audit-engagement.entities';

@Injectable()
export class AuditTrailService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly auditRepo: Repository<AuditLogEntity>
  ) {}

  async log(params: {
    userId?: string | null;
    actorName: string;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    summary: string;
    correlationId?: string;
    ipAddress?: string | null;
  }) {
    const entry = this.auditRepo.create({
      id: uuid(),
      userId: params.userId ?? null,
      actorName: params.actorName,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? null,
      summary: params.summary,
      correlationId: params.correlationId || uuid(),
      ipAddress: params.ipAddress ?? null,
    });
    return this.auditRepo.save(entry);
  }
}
