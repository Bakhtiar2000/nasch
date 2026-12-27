import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { StorageService } from 'src/lib/storage.service';
import { AuditService } from 'src/main/audit/audit.service';
import { hrefProblem } from 'src/main/content/links';
import { cleanRichDoc, type RichDoc } from 'src/main/content/rich-text';
import {
  cleanCouponCode,
  pickLive,
  popupState,
  POPUP_BODY_MAX_CHARS,
  triggerProblem,
} from './popup-rules';
import type { SavePopupDto } from './popup.dto';
import { PopupRepository, type PopupRow } from './popup.repository';

/** The welcome pop-up (D-75): console CRUD and the one visitors see. */
@Injectable()
export class PopupService {
  constructor(
    private readonly repo: PopupRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  private view(p: PopupRow, now: Date) {
    return { ...p, body: p.body as RichDoc, state: popupState(p, now) };
  }

  /** What the storefront needs; `version` changes whenever staff save it. */
  private publicView(p: PopupRow) {
    return {
      id: p.id,
      version: p.updatedAt.toISOString(),
      title: p.title,
      body: p.body as RichDoc,
      imageUrl: p.imageUrl,
      imageAlt: p.imageAlt,
      ctaLabel: p.ctaLabel,
      ctaHref: p.ctaHref,
      couponCode: p.couponCode,
      pages: p.pages,
      trigger: p.trigger,
      triggerValue: p.triggerValue,
      frequency: p.frequency,
    };
  }

  /** Checks a whole pop-up and returns the row to store. */
  private data(dto: SavePopupDto) {
    const body = cleanRichDoc(dto.body, POPUP_BODY_MAX_CHARS);
    if ('problem' in body) throw new BadRequestException(body.problem);
    const t = triggerProblem(dto.trigger, dto.triggerValue);
    if (t) throw new BadRequestException(t);
    if (dto.ctaLabel && !dto.ctaHref)
      throw new BadRequestException('A button needs an address');
    if (dto.ctaHref) {
      const p = hrefProblem(dto.ctaHref);
      if (p) throw new BadRequestException(p);
    }
    if (dto.imageUrl && !this.storage.isPublicMedia(dto.imageUrl))
      throw new BadRequestException('Upload the image here first');
    if (dto.imageUrl && !dto.imageAlt)
      throw new BadRequestException(
        'Describe the image (alt text) for people who cannot see it',
      );
    let couponCode: string | null = null;
    if (dto.couponCode) {
      couponCode = cleanCouponCode(dto.couponCode);
      if (!couponCode)
        throw new BadRequestException(
          'A coupon code is 3–40 letters, digits or hyphens',
        );
    }
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (startsAt && endsAt && endsAt <= startsAt)
      throw new BadRequestException('The end must be after the start');
    return {
      name: dto.name,
      title: dto.title,
      body: body.doc,
      imageUrl: dto.imageUrl ?? null,
      imageAlt: dto.imageUrl ? (dto.imageAlt ?? null) : null,
      ctaLabel: dto.ctaHref ? (dto.ctaLabel ?? null) : null,
      ctaHref: dto.ctaHref ?? null,
      couponCode,
      pages: dto.pages,
      trigger: dto.trigger,
      triggerValue: dto.trigger === 'EXIT' ? 0 : dto.triggerValue,
      frequency: dto.frequency,
      isActive: dto.isActive ?? false,
      startsAt,
      endsAt,
      priority: dto.priority ?? 0,
    };
  }

  async list() {
    const now = new Date();
    return (await this.repo.list()).map((p) => this.view(p, now));
  }

  async create(dto: SavePopupDto, userId: string) {
    const p = await this.repo.create({
      ...this.data(dto),
      createdBy: userId,
      updatedBy: userId,
    });
    return this.view(p, new Date());
  }

  async update(id: string, dto: SavePopupDto, userId: string) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Pop-up not found');
    const p = await this.repo.update(id, {
      ...this.data(dto),
      updatedBy: userId,
    });
    const now = new Date();
    const before = popupState(current, now);
    const after = popupState(p, now);
    if (before !== after)
      await this.audit.record({
        entityType: 'Popup',
        entityId: id,
        action: AuditAction.UPDATE,
        summary: `Pop-up "${p.name}" ${after === 'LIVE' ? 'now showing' : `now ${after.toLowerCase()}`}`,
        oldValues: { state: before },
        newValues: { state: after },
      });
    return this.view(p, now);
  }

  async remove(id: string) {
    if (!(await this.repo.byId(id)))
      throw new NotFoundException('Pop-up not found');
    await this.repo.delete(id);
    return { id };
  }

  /** The pop-up visitors see now, or null. */
  async live() {
    const now = new Date();
    const p = pickLive(await this.repo.live(now), now);
    return p ? this.publicView(p) : null;
  }
}
