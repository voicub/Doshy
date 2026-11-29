import { FakeBase } from "@test/support/fake-base";
import type { AutomationReply } from "@/features/automations/domain/automation.model";
import type { IAutomationsUseCase } from "@/features/automations/domain/automations.usecase.interface";

/** Answers every call with `reply` (a 200 `{ ok: true }` unless a test sets another) and records what it was asked. */
export class FakeAutomationsUseCase extends FakeBase<keyof IAutomationsUseCase> implements IAutomationsUseCase {
  reply: AutomationReply = { status: 200, body: { ok: true } };

  async list(req: Request): Promise<AutomationReply> {
    await this.enter("list", [req.url]);
    return this.reply;
  }

  async create(req: Request, body: unknown): Promise<AutomationReply> {
    await this.enter("create", [req.url, body]);
    return this.reply;
  }

  async setEnabled(req: Request, id: unknown, enabled: unknown): Promise<AutomationReply> {
    await this.enter("setEnabled", [req.url, id, enabled]);
    return this.reply;
  }

  async remove(req: Request, id: unknown): Promise<AutomationReply> {
    await this.enter("remove", [req.url, id]);
    return this.reply;
  }

  async act(req: Request): Promise<AutomationReply> {
    await this.enter("act", [req.url]);
    return this.reply;
  }
}
