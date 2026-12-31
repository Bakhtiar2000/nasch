import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Locale } from 'src/generated/prisma';
import { pickTranslation } from 'src/common/translation';
import { slugify, uniqueSlug } from 'src/common/slug';
import { AuditService } from 'src/main/audit/audit.service';
import {
  buildTree,
  descendantIds,
  moveProblem,
  type TreeNode,
} from './category-rules';
import { SaveCategoryDto } from './category.dto';
import { CategoryRepository } from './category.repository';

type Row = Awaited<ReturnType<CategoryRepository['findAll']>>[number];

const view = (c: Row, locale: Locale) => {
  const t = pickTranslation(c.translations, locale);
  return {
    id: c.id,
    slug: c.slug,
    parentId: c.parentId,
    name: t?.name ?? c.slug,
    description: t?.description ?? null,
    metaTitle: t?.metaTitle ?? null,
    metaDescription: t?.metaDescription ?? null,
    imageUrl: c.imageUrl,
  };
};

@Injectable()
export class CategoryService {
  constructor(
    private readonly repo: CategoryRepository,
    private readonly audit: AuditService,
  ) {}

  // ---- public (active only) ------------------------------------------

  async flat(locale: Locale) {
    return (await this.repo.findAll(true)).map((c) => view(c, locale));
  }

  async tree(locale: Locale) {
    const rows = await this.activeReachable();
    const out = (n: TreeNode<Row>): unknown => ({
      ...view(n.item, locale),
      children: n.children.map(out),
    });
    return buildTree(rows).map(out);
  }

  /** Active categories whose whole ancestry is active: a hidden parent hides its children. */
  private async activeReachable() {
    const all = await this.repo.findAll(false);
    const byId = new Map(all.map((c) => [c.id, c]));
    const ok = (c: Row): boolean =>
      c.isActive &&
      (!c.parentId || (byId.has(c.parentId) && ok(byId.get(c.parentId)!)));
    return all.filter(ok);
  }

  /** Ids of every category a shopper can reach, for the sitemap and product feeds. */
  async reachableIds(): Promise<Set<string>> {
    return new Set((await this.activeReachable()).map((c) => c.id));
  }

  async bySlug(slug: string, locale: Locale) {
    const reachable = await this.activeReachable();
    const found = reachable.find((c) => c.slug === slug);
    if (!found) throw new NotFoundException('Category not found');
    const children = reachable.filter((c) => c.parentId === found.id);
    const trail: Row[] = [];
    for (let cur: Row | undefined = found; cur;) {
      trail.unshift(cur);
      cur = cur.parentId
        ? reachable.find((c) => c.id === cur!.parentId)
        : undefined;
    }
    return {
      ...view(found, locale),
      children: children.map((c) => view(c, locale)),
      breadcrumb: trail.map((c) => ({
        slug: c.slug,
        name: view(c, locale).name,
      })),
    };
  }

  /** Ids of a category and everything under it (only if publicly reachable). */
  async scopeIds(slug: string): Promise<string[] | null> {
    const reachable = await this.activeReachable();
    const found = reachable.find((c) => c.slug === slug);
    if (!found) return null;
    return descendantIds(found.id, reachable);
  }

  // ---- admin ---------------------------------------------------------

  async adminList() {
    const [rows, counts] = await Promise.all([
      this.repo.findAll(false),
      this.repo.productCounts(),
    ]);
    const n = new Map(counts.map((c) => [c.categoryId, c._count._all]));
    return rows.map((c) => ({
      id: c.id,
      slug: c.slug,
      parentId: c.parentId,
      imageUrl: c.imageUrl,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      translations: c.translations,
      activeProducts: n.get(c.id) ?? 0,
    }));
  }

  private checkTranslations(dto: SaveCategoryDto) {
    const locales = dto.translations.map((t) => t.locale);
    if (new Set(locales).size !== locales.length)
      throw new BadRequestException('Each language may appear once');
    if (dto.translations.some((t) => !t.name.trim()))
      throw new BadRequestException('Every translation needs a name');
  }

  private clean(dto: SaveCategoryDto) {
    return dto.translations.map((t) => ({
      locale: t.locale,
      name: t.name.trim(),
      description: t.description?.trim() || null,
      metaTitle: t.metaTitle?.trim() || null,
      metaDescription: t.metaDescription?.trim() || null,
    }));
  }

  async create(dto: SaveCategoryDto) {
    this.checkTranslations(dto);
    const problem = moveProblem(
      null,
      dto.parentId ?? null,
      await this.repo.findShape(),
    );
    if (problem) throw new BadRequestException(problem);

    const name = (
      dto.translations.find((t) => t.locale === Locale.en) ??
      dto.translations[0]
    ).name;
    let slug: string;
    if (dto.slug) {
      slug = slugify(dto.slug);
      if (await this.repo.slugTaken(slug))
        throw new ConflictException('That slug is already used');
    } else {
      slug = await uniqueSlug(name, (s) => this.repo.slugTaken(s), 'category');
    }
    const created = await this.repo.create(
      {
        slug,
        parentId: dto.parentId ?? null,
        imageUrl: dto.imageUrl ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
      this.clean(dto),
    );
    await this.audit.record({
      entityType: 'Category',
      entityId: created.id,
      action: AuditAction.CREATE,
      summary: `Category "${name}" created`,
    });
    return created;
  }

  async update(id: string, dto: SaveCategoryDto) {
    this.checkTranslations(dto);
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Category not found');
    if (dto.parentId !== undefined && dto.parentId !== current.parentId) {
      const problem = moveProblem(
        id,
        dto.parentId ?? null,
        await this.repo.findShape(),
      );
      if (problem) throw new BadRequestException(problem);
    }
    let slug = current.slug;
    if (dto.slug && slugify(dto.slug) !== current.slug) {
      slug = slugify(dto.slug);
      if (await this.repo.slugTaken(slug, id))
        throw new ConflictException('That slug is already used');
    }
    const updated = await this.repo.update(
      id,
      {
        slug,
        parentId: dto.parentId === undefined ? current.parentId : dto.parentId,
        imageUrl: dto.imageUrl === undefined ? current.imageUrl : dto.imageUrl,
        sortOrder: dto.sortOrder ?? current.sortOrder,
        isActive: dto.isActive ?? current.isActive,
      },
      this.clean(dto),
    );
    const changed = [
      slug !== current.slug && 'slug',
      updated.parentId !== current.parentId && 'parent',
      updated.isActive !== current.isActive && 'visibility',
      updated.sortOrder !== current.sortOrder && 'order',
    ].filter(Boolean);
    await this.audit.record({
      entityType: 'Category',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Category "${slug}" updated`,
      newValues: { changed },
    });
    return updated;
  }

  async remove(id: string) {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Category not found');
    const { children, products } = await this.repo.counts(id);
    if (children || products)
      throw new ConflictException(
        'This category still has sub-categories or products. Move them first, or hide the category instead.',
      );
    await this.repo.delete(id);
    await this.audit.record({
      entityType: 'Category',
      entityId: id,
      action: AuditAction.DELETE,
      summary: `Category "${current.slug}" deleted`,
    });
  }
}
