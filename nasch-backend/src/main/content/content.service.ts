import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  ContentKind,
  ContentStatus,
  Locale,
  MenuPlacement,
  Prisma,
} from 'src/generated/prisma';
import { StorageService } from 'src/lib/storage.service';
import { AuditService } from 'src/main/audit/audit.service';
import {
  bannerState,
  cleanBlocks,
  cleanMenu,
  contentState,
  hrefProblem,
  normalizePath,
  redirectProblem,
  isReservedSlug,
  sectionsProblem,
  type Block,
} from './content-rules';
import type {
  CreateBannerDto,
  CreateContentDto,
  CreateRedirectDto,
  HomeSectionsDto,
  PublishContentDto,
  SaveMenuDto,
  UpdateBannerDto,
  UpdateContentDto,
} from './content.dto';
import {
  ContentRepository,
  type BannerRow,
  type ContentListRow,
  type ContentRow,
} from './content.repository';

const POSTS_PER_PAGE = 12;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

const pick = <T>(locale: Locale, bn: T, en: T) =>
  locale === Locale.en ? en : bn;

@Injectable()
export class ContentService {
  constructor(
    private readonly repo: ContentRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  // ---- views -------------------------------------------------------------

  private listView(r: ContentListRow, now: Date) {
    return {
      id: r.id,
      kind: r.kind,
      slug: r.slug,
      state: contentState(r, now),
      publishAt: r.publishAt,
      showInFooter: r.showInFooter,
      titleBn: r.titleBn,
      titleEn: r.titleEn,
      summaryBn: r.summaryBn,
      summaryEn: r.summaryEn,
      coverUrl: r.coverUrl,
      updatedAt: r.updatedAt,
    };
  }

  private fullView(r: ContentRow, now: Date) {
    return {
      ...this.listView(r, now),
      blocksBn: r.blocksBn as Block[],
      blocksEn: r.blocksEn as Block[],
    };
  }

  /** What a visitor sees; a language without blocks shows the other's. */
  private publicView(r: ContentRow, locale: Locale) {
    const own = pick(locale, r.blocksBn, r.blocksEn) as Block[];
    const other = pick(locale, r.blocksEn, r.blocksBn) as Block[];
    const fallback = own.length === 0 && other.length > 0;
    return {
      kind: r.kind,
      slug: r.slug,
      title: pick(locale, r.titleBn, r.titleEn),
      summary: pick(locale, r.summaryBn, r.summaryEn),
      blocks: fallback ? other : own,
      // The language the blocks are written in, for the page's lang attribute.
      blocksLocale: fallback
        ? locale === Locale.en
          ? Locale.bn
          : Locale.en
        : locale,
      coverUrl: r.coverUrl,
      publishedAt: r.publishAt,
      updatedAt: r.updatedAt,
    };
  }

  private cardView(r: ContentListRow, locale: Locale) {
    return {
      slug: r.slug,
      title: pick(locale, r.titleBn, r.titleEn),
      summary: pick(locale, r.summaryBn, r.summaryEn),
      coverUrl: r.coverUrl,
      publishedAt: r.publishAt,
    };
  }

  private bannerView(b: BannerRow, now: Date) {
    return { ...b, state: bannerState(b, now) };
  }

  private bannerPublic(b: BannerRow, locale: Locale) {
    return {
      id: b.id,
      placement: b.placement,
      title: pick(locale, b.titleBn, b.titleEn),
      text: pick(locale, b.textBn, b.textEn),
      cta: pick(locale, b.ctaBn, b.ctaEn),
      href: b.href,
      imageUrl: b.imageUrl,
    };
  }

  // ---- checks ------------------------------------------------------------

  private blocks(raw: unknown, lang: string): Block[] {
    const r = cleanBlocks(raw, (u) => this.storage.isPublicMedia(u));
    if ('problem' in r)
      throw new BadRequestException(`${lang} content: ${r.problem}`);
    return r.blocks;
  }

  private media(url: string | null | undefined, what: string) {
    if (url && !this.storage.isPublicMedia(url))
      throw new BadRequestException(`Upload the ${what} here first`);
  }

  private slug(slug: string) {
    if (isReservedSlug(slug))
      throw new BadRequestException(
        `"${slug}" is a shop address already; choose another`,
      );
  }

  // ---- pages and posts: console -----------------------------------------

  async list(kind?: ContentKind) {
    const now = new Date();
    return (await this.repo.list(kind)).map((r) => this.listView(r, now));
  }

  async one(id: string) {
    const r = await this.repo.byId(id);
    if (!r) throw new NotFoundException('Page not found');
    return this.fullView(r, new Date());
  }

  async create(dto: CreateContentDto, userId: string) {
    this.slug(dto.slug);
    this.media(dto.coverUrl, 'cover image');
    try {
      const r = await this.repo.create({
        kind: dto.kind,
        slug: dto.slug,
        titleBn: dto.titleBn ?? null,
        titleEn: dto.titleEn,
        summaryBn: dto.summaryBn ?? null,
        summaryEn: dto.summaryEn ?? null,
        blocksBn: this.blocks(dto.blocksBn ?? [], 'Bengali'),
        blocksEn: this.blocks(dto.blocksEn, 'English'),
        coverUrl: dto.coverUrl ?? null,
        showInFooter: dto.kind === ContentKind.PAGE && !!dto.showInFooter,
        createdBy: userId,
        updatedBy: userId,
      });
      return this.fullView(r, new Date());
    } catch (e) {
      if (isUnique(e))
        throw new ConflictException('Another page or post has that address');
      throw e;
    }
  }

  async update(id: string, dto: UpdateContentDto, userId: string) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Page not found');
    if (dto.slug !== undefined) this.slug(dto.slug);
    this.media(dto.coverUrl, 'cover image');
    const data: Prisma.ContentPageUncheckedUpdateInput = { updatedBy: userId };
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.titleBn !== undefined) data.titleBn = dto.titleBn;
    if (dto.titleEn !== undefined) data.titleEn = dto.titleEn;
    if (dto.summaryBn !== undefined) data.summaryBn = dto.summaryBn;
    if (dto.summaryEn !== undefined) data.summaryEn = dto.summaryEn;
    if (dto.coverUrl !== undefined) data.coverUrl = dto.coverUrl;
    if (dto.blocksBn !== undefined)
      data.blocksBn = this.blocks(dto.blocksBn, 'Bengali');
    if (dto.blocksEn !== undefined)
      data.blocksEn = this.blocks(dto.blocksEn, 'English');
    if (dto.showInFooter !== undefined)
      data.showInFooter = current.kind === ContentKind.PAGE && dto.showInFooter;
    try {
      const r = await this.repo.update(id, data);
      if (
        current.slug !== r.slug &&
        contentState(current, new Date()) === 'LIVE'
      )
        await this.audit.record({
          entityType: 'ContentPage',
          entityId: id,
          action: AuditAction.UPDATE,
          summary: `Live ${r.kind.toLowerCase()} moved: /${current.slug} → /${r.slug}`,
          oldValues: { slug: current.slug },
          newValues: { slug: r.slug },
        });
      return this.fullView(r, new Date());
    } catch (e) {
      if (isUnique(e))
        throw new ConflictException('Another page or post has that address');
      throw e;
    }
  }

  async publish(id: string, dto: PublishContentDto) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Page not found');
    const empty =
      (current.blocksBn as unknown[]).length === 0 &&
      (current.blocksEn as unknown[]).length === 0;
    if (empty)
      throw new BadRequestException('Add some content before publishing');
    const now = new Date();
    const at = dto.publishAt ? new Date(dto.publishAt) : now;
    if (at.getTime() - now.getTime() > YEAR_MS)
      throw new BadRequestException('Schedule at most a year ahead');
    const r = await this.repo.update(id, {
      status: ContentStatus.PUBLISHED,
      publishAt: at,
    });
    await this.audit.record({
      entityType: 'ContentPage',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `${r.kind === ContentKind.POST ? 'Post' : 'Page'} /${r.slug} ${at > now ? `scheduled for ${at.toISOString()}` : 'published'}`,
      oldValues: { status: current.status, publishAt: current.publishAt },
      newValues: { status: r.status, publishAt: r.publishAt },
    });
    return this.fullView(r, now);
  }

  async unpublish(id: string) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Page not found');
    const r = await this.repo.update(id, {
      status: ContentStatus.DRAFT,
      publishAt: null,
    });
    if (current.status !== ContentStatus.DRAFT)
      await this.audit.record({
        entityType: 'ContentPage',
        entityId: id,
        action: AuditAction.UPDATE,
        summary: `${r.kind === ContentKind.POST ? 'Post' : 'Page'} /${r.slug} taken down`,
        oldValues: { status: current.status, publishAt: current.publishAt },
        newValues: { status: r.status, publishAt: null },
      });
    return this.fullView(r, new Date());
  }

  async remove(id: string) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Page not found');
    if (contentState(current, new Date()) === 'LIVE')
      throw new ConflictException('Take it down before deleting it');
    await this.repo.delete(id);
    return { id };
  }

  // ---- pages and posts: storefront --------------------------------------

  async page(slug: string, locale: Locale) {
    const r = await this.repo.liveOne(ContentKind.PAGE, slug, new Date());
    if (!r) throw new NotFoundException('Page not found');
    return this.publicView(r, locale);
  }

  async post(slug: string, locale: Locale) {
    const r = await this.repo.liveOne(ContentKind.POST, slug, new Date());
    if (!r) throw new NotFoundException('Post not found');
    return this.publicView(r, locale);
  }

  async posts(locale: Locale, pageNumber = 1) {
    const { rows, total } = await this.repo.livePosts(
      new Date(),
      (pageNumber - 1) * POSTS_PER_PAGE,
      POSTS_PER_PAGE,
    );
    return {
      data: rows.map((r) => this.cardView(r, locale)),
      meta: {
        pageNumber,
        pageSize: POSTS_PER_PAGE,
        totalCount: total,
        totalPages: Math.max(1, Math.ceil(total / POSTS_PER_PAGE)),
      },
    };
  }

  async footer(locale: Locale) {
    return (await this.repo.footerPages(new Date())).map((p) => ({
      slug: p.slug,
      title: pick(locale, p.titleBn, p.titleEn),
    }));
  }

  async home(locale: Locale) {
    const now = new Date();
    const [sections, banners, posts] = await Promise.all([
      this.repo.sections(),
      this.repo.liveBanners(now),
      this.repo.livePosts(now, 0, 3),
    ]);
    const hero = banners.find((b) => b.placement === 'HERO');
    return {
      sections: sections.filter((s) => s.isActive).map((s) => s.key),
      hero: hero ? this.bannerPublic(hero, locale) : null,
      promos: banners
        .filter((b) => b.placement === 'PROMO')
        .slice(0, 3)
        .map((b) => this.bannerPublic(b, locale)),
      posts: posts.rows.map((r) => this.cardView(r, locale)),
    };
  }

  async sitemap() {
    return (await this.repo.sitemap(new Date())).map((r) => ({
      path: r.kind === ContentKind.POST ? `/blog/${r.slug}` : `/${r.slug}`,
      updatedAt: r.updatedAt,
    }));
  }

  // ---- banners -----------------------------------------------------------

  async banners() {
    const now = new Date();
    return (await this.repo.banners()).map((b) => this.bannerView(b, now));
  }

  private checkBanner(b: {
    href?: string | null;
    imageUrl?: string | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
  }) {
    if (b.href) {
      const p = hrefProblem(b.href);
      if (p) throw new BadRequestException(p);
    }
    this.media(b.imageUrl, 'banner image');
    if (b.startsAt && b.endsAt && b.endsAt <= b.startsAt)
      throw new BadRequestException('The end must be after the start');
  }

  private bannerData(dto: CreateBannerDto | UpdateBannerDto) {
    const date = (v: string | null | undefined) =>
      v === undefined ? undefined : v === null ? null : new Date(v);
    return {
      placement: dto.placement,
      titleBn: dto.titleBn,
      titleEn: dto.titleEn,
      textBn: dto.textBn,
      textEn: dto.textEn,
      ctaBn: dto.ctaBn,
      ctaEn: dto.ctaEn,
      href: dto.href,
      imageUrl: dto.imageUrl,
      startsAt: date(dto.startsAt),
      endsAt: date(dto.endsAt),
      isActive: dto.isActive,
      sortOrder: dto.sortOrder,
    };
  }

  async createBanner(dto: CreateBannerDto) {
    const data = this.bannerData(dto);
    this.checkBanner(data);
    const b = await this.repo.createBanner({
      ...data,
      placement: dto.placement,
      titleBn: dto.titleBn ?? null,
      titleEn: dto.titleEn,
    });
    return this.bannerView(b, new Date());
  }

  async updateBanner(id: string, dto: UpdateBannerDto) {
    const current = await this.repo.bannerById(id);
    if (!current) throw new NotFoundException('Banner not found');
    const data = this.bannerData(dto);
    this.checkBanner({
      href: data.href === undefined ? current.href : data.href,
      imageUrl: data.imageUrl === undefined ? current.imageUrl : data.imageUrl,
      startsAt: data.startsAt === undefined ? current.startsAt : data.startsAt,
      endsAt: data.endsAt === undefined ? current.endsAt : data.endsAt,
    });
    const b = await this.repo.updateBanner(id, data);
    return this.bannerView(b, new Date());
  }

  async removeBanner(id: string) {
    if (!(await this.repo.bannerById(id)))
      throw new NotFoundException('Banner not found');
    await this.repo.deleteBanner(id);
    return { id };
  }

  // ---- homepage sections --------------------------------------------------

  sections() {
    return this.repo.sections();
  }

  async saveSections(dto: HomeSectionsDto) {
    const p = sectionsProblem(dto.sections.map((s) => s.key));
    if (p) throw new BadRequestException(p);
    const before = await this.repo.sections();
    await this.repo.saveSections(dto.sections);
    const after = await this.repo.sections();
    const show = (l: typeof after) =>
      l.map((s) => (s.isActive ? s.key : `(${s.key})`)).join(', ');
    if (show(before) !== show(after))
      await this.audit.record({
        entityType: 'HomeSection',
        action: AuditAction.UPDATE,
        summary: 'Homepage sections changed',
        oldValues: { sections: show(before) },
        newValues: { sections: show(after) },
      });
    return after;
  }

  // ---- menus (D-58) ---------------------------------------------------------

  /** Both menus in the reader's language: the storefront's header and footer. */
  async publicMenus(locale: Locale) {
    const rows = await this.repo.menus();
    const of = (menu: MenuPlacement) =>
      rows
        .filter((r) => r.menu === menu)
        .map((r) => ({
          label: pick(locale, r.labelBn, r.labelEn),
          href: r.href,
        }));
    return {
      header: of(MenuPlacement.HEADER),
      footer: of(MenuPlacement.FOOTER),
    };
  }

  async menu(menu: MenuPlacement) {
    return (await this.repo.menus(menu)).map(({ labelBn, labelEn, href }) => ({
      labelBn,
      labelEn,
      href,
    }));
  }

  async saveMenu(menu: MenuPlacement, dto: SaveMenuDto) {
    const r = cleanMenu(dto.items);
    if ('problem' in r) throw new BadRequestException(r.problem);
    const before = await this.menu(menu);
    await this.repo.saveMenu(menu, r.items);
    const after = await this.menu(menu);
    const show = (l: typeof after) =>
      l.map((i) => `${i.labelEn} → ${i.href}`).join('; ') || '(empty)';
    if (show(before) !== show(after))
      await this.audit.record({
        entityType: 'MenuItem',
        entityId: menu,
        action: AuditAction.UPDATE,
        summary: `${menu === MenuPlacement.HEADER ? 'Header' : 'Footer'} menu changed`,
        oldValues: { links: show(before) },
        newValues: { links: show(after) },
      });
    return after;
  }

  // ---- redirects ------------------------------------------------------------

  redirects() {
    return this.repo.redirects();
  }

  async createRedirect(dto: CreateRedirectDto, userId: string) {
    const from = normalizePath(dto.fromPath);
    if (!from)
      throw new BadRequestException(
        'The old address must be a path such as /product/old-name',
      );
    const p = redirectProblem(from, dto.toPath, await this.repo.redirects());
    if (p) throw new BadRequestException(p);
    try {
      return await this.repo.createRedirect({
        fromPath: from,
        toPath: dto.toPath,
        permanent: dto.permanent ?? true,
        createdBy: userId,
      });
    } catch (e) {
      if (isUnique(e))
        throw new ConflictException('That address is already redirected');
      throw e;
    }
  }

  async removeRedirect(id: string) {
    if (!(await this.repo.redirectById(id)))
      throw new NotFoundException('Redirect not found');
    await this.repo.deleteRedirect(id);
    return { id };
  }

  async lookupRedirect(path: string) {
    const from = normalizePath(path);
    const r = from ? await this.repo.redirectFrom(from) : null;
    if (!r) throw new NotFoundException('No redirect');
    return r;
  }
}
