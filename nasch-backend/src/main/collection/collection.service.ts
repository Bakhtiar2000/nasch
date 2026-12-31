import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Locale } from 'src/generated/prisma';
import { slugify, uniqueSlug } from 'src/common/slug';
import { ContentService } from 'src/main/content/content.service';
import { pickTranslation } from 'src/common/translation';
import { AuditService } from 'src/main/audit/audit.service';
import { PricingService } from 'src/main/pricing/pricing.service';
import { SaveCollectionDto } from './collection.dto';
import { CollectionRepository } from './collection.repository';

type Row = NonNullable<Awaited<ReturnType<CollectionRepository['byId']>>>;

/** A collection shows only while active and inside its date window. */
export const isLive = (
  c: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now = new Date(),
) =>
  c.isActive &&
  (!c.startsAt || c.startsAt <= now) &&
  (!c.endsAt || c.endsAt >= now);

@Injectable()
export class CollectionService {
  constructor(
    private readonly repo: CollectionRepository,
    private readonly audit: AuditService,
    private readonly pricing: PricingService,
    private readonly content: ContentService,
  ) {}

  private view(c: Row, locale: Locale, count?: number) {
    const t = pickTranslation(c.translations, locale);
    return {
      id: c.id,
      slug: c.slug,
      kind: c.kind,
      name: t?.name ?? c.slug,
      description: t?.description ?? null,
      imageUrl: c.imageUrl,
      noindex: c.noindex,
      productCount: count,
    };
  }

  async publicList(locale: Locale) {
    const live = (await this.repo.all()).filter((c) => isLive(c));
    const counts = new Map(
      (await this.repo.activeCounts(live.map((c) => c.id))).map((r) => [
        r.collectionId,
        r._count._all,
      ]),
    );
    return live
      .filter((c) => (counts.get(c.id) ?? 0) > 0)
      .map((c) => this.view(c, locale, counts.get(c.id) ?? 0));
  }

  async publicOne(slug: string, locale: Locale) {
    const c = await this.repo.bySlug(slug);
    if (!c || !isLive(c)) throw new NotFoundException('Collection not found');
    // The landing page of a running campaign (D-47) says what is off, and until when.
    const campaign = this.pricing.runningOn(c.id);
    return {
      ...this.view(c, locale),
      campaign: campaign
        ? {
            discountType: campaign.discountType,
            discountValue: campaign.discountValue.toString(),
            endsAt: campaign.endsAt,
          }
        : null,
    };
  }

  async adminList() {
    const rows = await this.repo.all();
    return rows.map((c) => ({
      id: c.id,
      slug: c.slug,
      kind: c.kind,
      imageUrl: c.imageUrl,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      noindex: c.noindex,
      translations: c.translations,
      productIds: c.products.map((p) => p.productId),
      live: isLive(c),
    }));
  }

  async save(id: string | null, dto: SaveCollectionDto) {
    const locales = dto.translations.map((t) => t.locale);
    if (new Set(locales).size !== locales.length)
      throw new BadRequestException('Each language may appear once');
    if (dto.translations.some((t) => !t.name.trim()))
      throw new BadRequestException('Every translation needs a name');
    if (new Set(dto.productIds).size !== dto.productIds.length)
      throw new BadRequestException('A product can be listed once');
    if (
      dto.startsAt &&
      dto.endsAt &&
      new Date(dto.endsAt) <= new Date(dto.startsAt)
    )
      throw new BadRequestException(
        'The end date must be after the start date',
      );
    if (
      (await this.repo.existingProducts(dto.productIds)) !==
      dto.productIds.length
    )
      throw new BadRequestException('Unknown product in the list');

    const current = id ? await this.repo.byId(id) : null;
    if (id && !current) throw new NotFoundException('Collection not found');

    const name = (
      dto.translations.find((t) => t.locale === Locale.en) ??
      dto.translations[0]
    ).name;
    let slug = current?.slug ?? '';
    if (dto.slug && slugify(dto.slug) !== slug) {
      slug = slugify(dto.slug);
      if (await this.repo.slugTaken(slug, id ?? undefined))
        throw new ConflictException('That slug is already used');
    } else if (!slug)
      slug = await uniqueSlug(
        name,
        (s) => this.repo.slugTaken(s),
        'collection',
      );

    const row = await this.repo.save(
      id,
      {
        slug,
        kind: dto.kind,
        imageUrl: dto.imageUrl ?? null,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
        noindex: dto.noindex ?? false,
      },
      dto.translations.map((t) => ({
        locale: t.locale,
        name: t.name.trim(),
        description: t.description?.trim() || null,
      })),
      dto.productIds,
    );
    // A collection that was on show keeps its old address working (D-84).
    if (current && current.slug !== slug && current.isActive)
      await this.content.followRename(
        `/collection/${current.slug}`,
        `/collection/${slug}`,
        null,
      );
    // Membership decides which products a campaign prices.
    await this.pricing.refresh();
    await this.audit.record({
      entityType: 'Collection',
      entityId: row.id,
      action: id ? AuditAction.UPDATE : AuditAction.CREATE,
      summary: `Collection "${name}" ${id ? 'updated' : 'created'}`,
    });
    return row;
  }

  async remove(id: string) {
    const c = await this.repo.byId(id);
    if (!c) throw new NotFoundException('Collection not found');
    if (await this.repo.campaignCount(id))
      throw new ConflictException(
        'This collection has campaigns. Delete or move them first.',
      );
    await this.repo.delete(id);
    await this.audit.record({
      entityType: 'Collection',
      entityId: id,
      action: AuditAction.DELETE,
      summary: `Collection "${c.slug}" deleted`,
    });
  }
}
