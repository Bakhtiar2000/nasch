import { Injectable } from '@nestjs/common';
import {
  ContentKind,
  ContentStatus,
  MenuPlacement,
  Prisma,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import type { RenamePlan } from './content-rules';

const LIST = {
  id: true,
  kind: true,
  slug: true,
  status: true,
  publishAt: true,
  showInFooter: true,
  noindex: true,
  titleBn: true,
  titleEn: true,
  summaryBn: true,
  summaryEn: true,
  coverUrl: true,
  updatedAt: true,
} satisfies Prisma.ContentPageSelect;

export type ContentListRow = Prisma.ContentPageGetPayload<{
  select: typeof LIST;
}>;
export type ContentRow = Prisma.ContentPageGetPayload<object>;
export type BannerRow = Prisma.BannerGetPayload<object>;

/** Published, and its moment has come. */
const live = (now: Date): Prisma.ContentPageWhereInput => ({
  status: ContentStatus.PUBLISHED,
  publishAt: { lte: now },
});

@Injectable()
export class ContentRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---- pages and posts -------------------------------------------------

  list(kind?: ContentKind) {
    return this.prisma.contentPage.findMany({
      where: kind ? { kind } : {},
      select: LIST,
      orderBy: [{ kind: 'asc' }, { updatedAt: 'desc' }],
      take: 500,
    });
  }

  byId(id: string) {
    return this.prisma.contentPage.findUnique({ where: { id } });
  }

  bySlug(slug: string) {
    return this.prisma.contentPage.findUnique({
      where: { slug },
      select: { id: true },
    });
  }

  create(data: Prisma.ContentPageUncheckedCreateInput) {
    return this.prisma.contentPage.create({ data });
  }

  update(id: string, data: Prisma.ContentPageUncheckedUpdateInput) {
    return this.prisma.contentPage.update({ where: { id }, data });
  }

  delete(id: string) {
    return this.prisma.contentPage.delete({ where: { id } });
  }

  liveOne(kind: ContentKind, slug: string, now: Date) {
    return this.prisma.contentPage.findFirst({
      where: { kind, slug, ...live(now) },
    });
  }

  async livePosts(now: Date, skip: number, take: number) {
    const where = { kind: ContentKind.POST, ...live(now) };
    const [rows, total] = await Promise.all([
      this.prisma.contentPage.findMany({
        where,
        select: LIST,
        orderBy: { publishAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.contentPage.count({ where }),
    ]);
    return { rows, total };
  }

  footerPages(now: Date) {
    return this.prisma.contentPage.findMany({
      where: { kind: ContentKind.PAGE, showInFooter: true, ...live(now) },
      select: { slug: true, titleBn: true, titleEn: true },
      orderBy: { titleEn: 'asc' },
      take: 20,
    });
  }

  sitemap(now: Date) {
    return this.prisma.contentPage.findMany({
      where: { ...live(now), noindex: false },
      select: { kind: true, slug: true, updatedAt: true },
      orderBy: { slug: 'asc' },
      take: 5000,
    });
  }

  // ---- banners ---------------------------------------------------------

  banners() {
    return this.prisma.banner.findMany({
      orderBy: [
        { placement: 'asc' },
        { sortOrder: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }

  bannerById(id: string) {
    return this.prisma.banner.findUnique({ where: { id } });
  }

  liveBanners(now: Date) {
    return this.prisma.banner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      // Hero, offers and one or two per page (PAGE_BANNER_KEYS).
      take: 60,
    });
  }

  createBanner(data: Prisma.BannerUncheckedCreateInput) {
    return this.prisma.banner.create({ data });
  }

  updateBanner(id: string, data: Prisma.BannerUncheckedUpdateInput) {
    return this.prisma.banner.update({ where: { id }, data });
  }

  deleteBanner(id: string) {
    return this.prisma.banner.delete({ where: { id } });
  }

  // ---- homepage sections -----------------------------------------------

  sections() {
    return this.prisma.homeSection.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  section(id: string) {
    return this.prisma.homeSection.findUnique({ where: { id } });
  }

  /** Appended at the bottom of the page. */
  async createSection(data: {
    type: string;
    settings: Prisma.InputJsonValue;
    isActive: boolean;
  }) {
    const last = await this.prisma.homeSection.aggregate({
      _max: { sortOrder: true },
    });
    return this.prisma.homeSection.create({
      data: { ...data, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  }

  updateSection(
    id: string,
    data: { settings?: Prisma.InputJsonValue; isActive?: boolean },
  ) {
    return this.prisma.homeSection.update({ where: { id }, data });
  }

  deleteSection(id: string) {
    return this.prisma.homeSection.delete({ where: { id } });
  }

  /** The list order is the page order. */
  saveSections(list: { id: string; isActive: boolean }[]) {
    return this.prisma.$transaction(
      list.map((s, i) =>
        this.prisma.homeSection.update({
          where: { id: s.id },
          data: { sortOrder: i, isActive: s.isActive },
        }),
      ),
    );
  }

  // ---- menus (D-58) ----------------------------------------------------

  menus(menu?: MenuPlacement) {
    return this.prisma.menuItem.findMany({
      where: menu ? { menu } : {},
      select: { menu: true, labelBn: true, labelEn: true, href: true },
      orderBy: [{ menu: 'asc' }, { sortOrder: 'asc' }],
    });
  }

  /** Replaces a whole menu in one transaction; the list order is the order. */
  saveMenu(
    menu: MenuPlacement,
    items: { labelBn: string | null; labelEn: string; href: string }[],
  ) {
    return this.prisma.$transaction([
      this.prisma.menuItem.deleteMany({ where: { menu } }),
      this.prisma.menuItem.createMany({
        data: items.map((it, sortOrder) => ({ ...it, menu, sortOrder })),
      }),
    ]);
  }

  // ---- redirects -------------------------------------------------------

  redirects() {
    return this.prisma.redirect.findMany({
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });
  }

  redirectFrom(fromPath: string) {
    return this.prisma.redirect.findUnique({
      where: { fromPath },
      select: { toPath: true, permanent: true },
    });
  }

  createRedirect(data: Prisma.RedirectUncheckedCreateInput) {
    return this.prisma.redirect.create({ data });
  }

  /** A rename's redirects, all or none (`renamePlan`). */
  async applyRename(plan: RenamePlan, createdBy: string | null) {
    if (!plan.create) return;
    const { fromPath, toPath } = plan.create;
    await this.prisma.$transaction([
      this.prisma.redirect.deleteMany({
        where: { id: { in: plan.remove } },
      }),
      this.prisma.redirect.updateMany({
        where: { id: { in: plan.repoint } },
        data: { toPath },
      }),
      this.prisma.redirect.upsert({
        where: { fromPath },
        create: { fromPath, toPath, permanent: true, createdBy },
        update: { toPath, permanent: true },
      }),
    ]);
  }

  deleteRedirect(id: string) {
    return this.prisma.redirect.delete({ where: { id } });
  }

  redirectById(id: string) {
    return this.prisma.redirect.findUnique({ where: { id } });
  }
}
