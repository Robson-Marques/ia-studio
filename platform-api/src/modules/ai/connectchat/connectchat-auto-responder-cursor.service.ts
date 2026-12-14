import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
type Cursor = {
  sequence: string;
  inflight?: string;
  lease?: number;
  claim?: string;
};
@Injectable()
export class ConnectchatAutoResponderCursorService {
  constructor(private readonly prisma: PrismaService) {}
  state(raw: unknown): Cursor {
    const row = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    return {
      sequence: typeof row.sequence === 'string' && /^\d+$/.test(row.sequence) ? row.sequence : '0',
      inflight: typeof row.inflight === 'string' ? row.inflight : undefined,
      lease: typeof row.lease === 'number' ? row.lease : undefined,
      claim: typeof row.claim === 'string' ? row.claim : undefined,
    };
  }
  async checkpoint(key: string, sequence: string): Promise<void> {
    await this.prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: { sequence } },
      update: { value: { sequence } },
    });
  }
  // Serializa todos os workers atravÃ©s de advisory lock + cursor com lease.
  // NÃ£o usa lock de memÃ³ria como garantia de deduplicaÃ§Ã£o.
  async claim(key: string, sequence: string, claim: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<
        Array<{
          acquired: boolean;
        }>
      >`SELECT pg_try_advisory_xact_lock(hashtext(${key}), 7236) AS acquired`;
      if (!lock[0]?.acquired) return false;
      const row = await tx.systemSetting.findUnique({ where: { key } });
      const current = this.state(row?.value);
      if (BigInt(current.sequence) >= BigInt(sequence)) return false;
      if (current.lease && current.lease > Date.now()) return false;
      const value = { ...current, inflight: sequence, lease: Date.now() + 180000, claim };
      await tx.systemSetting.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue },
        update: { value: value as Prisma.InputJsonValue },
      });
      return true;
    });
  }
  async complete(key: string, sequence: string, claim: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<
        Array<{
          acquired: boolean;
        }>
      >`SELECT pg_advisory_xact_lock(hashtext(${key}), 7236)::text AS acquired`;
      void lock;
      const row = await tx.systemSetting.findUnique({ where: { key } });
      const current = this.state(row?.value);
      if (current.claim !== claim) return;
      const resolved = BigInt(sequence) > BigInt(current.sequence) ? sequence : current.sequence;
      await tx.systemSetting.update({ where: { key }, data: { value: { sequence: resolved } } });
    });
  }
}
