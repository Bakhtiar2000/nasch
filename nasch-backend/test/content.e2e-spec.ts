import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('content: pages, posts, banners, homepage, redirects (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const tag = () => randomBytes(4).toString('hex');
  // Public bucket address in the e2e environment (S3_PUBLIC_URL unset).
  const MEDIA = 'http://localhost:9100/nasch-public/media';
  const HOUR = 3_600_000;

  const post = (path: string, body: unknown, status = 201) =>
    api()
      .post(`${API}${path}`)
      .set(bearer(owner))
      .send(body as object)
      .expect(status);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('a page goes draft → scheduled → live → down, in plain blocks only', async () => {
    const slug = `about-${tag()}`;
    const base = {
      kind: 'PAGE',
      slug,
      titleBn: 'আমাদের কথা',
      titleEn: 'About us',
      blocksBn: [],
      blocksEn: [
        { type: 'heading', text: 'Our story', level: 2 },
        { type: 'paragraph', text: 'Made by hand in Dhaka.' },
        { type: 'image', url: `${MEDIA}/box.webp`, alt: 'A gift box' },
        { type: 'faq', question: 'Do you deliver?', answer: 'Yes.' },
      ],
      showInFooter: true,
    };

    // Nothing that is not a block, no image from elsewhere, no shop address.
    const bad = (over: object) =>
      post('/admin/content', { ...base, ...over }, 400);
    expect(
      (await bad({ blocksEn: [{ type: 'html', html: '<script>x</script>' }] }))
        .body.message,
    ).toMatch(/unknown block type/);
    await bad({
      blocksEn: [{ type: 'image', url: 'https://evil.test/x.png', alt: 'x' }],
    });
    await bad({
      blocksEn: [{ type: 'link', label: 'x', href: 'javascript:alert(1)' }],
    });
    await bad({ slug: 'checkout' });

    const page = data(await post('/admin/content', base));
    expect(page.state).toBe('DRAFT');
    await post('/admin/content', { ...base, titleEn: 'Twin' }, 409);
    await api().get(`${API}/content/pages/${slug}`).expect(404);

    // Scheduled: still not public.
    const later = data(
      await post(
        `/admin/content/${page.id}/publish`,
        { publishAt: new Date(Date.now() + HOUR).toISOString() },
        200,
      ),
    );
    expect(later.state).toBe('SCHEDULED');
    await api().get(`${API}/content/pages/${slug}`).expect(404);

    // Live now. A Bengali request gets the English page (D-72).
    expect(
      data(await post(`/admin/content/${page.id}/publish`, {}, 200)).state,
    ).toBe('LIVE');
    const bn = data(
      await api().get(`${API}/content/pages/${slug}?lang=bn`).expect(200),
    );
    expect(bn).toMatchObject({
      title: 'About us',
      blocksLocale: 'en',
      blocks: [
        { type: 'heading', text: 'Our story', level: 2 },
        { type: 'paragraph', text: 'Made by hand in Dhaka.' },
        { type: 'image', url: `${MEDIA}/box.webp`, alt: 'A gift box' },
        { type: 'faq', question: 'Do you deliver?', answer: 'Yes.' },
      ],
    });
    // A page is not a post.
    await api().get(`${API}/content/posts/${slug}`).expect(404);
    expect(
      data(await api().get(`${API}/content/footer?lang=en`).expect(200)),
    ).toContainEqual({ slug, title: 'About us' });
    expect(
      data(await api().get(`${API}/content/sitemap`).expect(200)),
    ).toContainEqual(expect.objectContaining({ path: `/${slug}` }));

    // A live page cannot be deleted; take it down first.
    await api()
      .delete(`${API}/admin/content/${page.id}`)
      .set(bearer(owner))
      .expect(409);
    await post(`/admin/content/${page.id}/unpublish`, {}, 200);
    await api().get(`${API}/content/pages/${slug}`).expect(404);
    await api()
      .delete(`${API}/admin/content/${page.id}`)
      .set(bearer(owner))
      .expect(200);

    const audit = await prisma.auditLog.findMany({
      where: { entityType: 'ContentPage', entityId: page.id },
      orderBy: { createdAt: 'asc' },
      select: { summary: true },
    });
    expect(audit.map((a) => a.summary)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/scheduled for/),
        `Page /${slug} published`,
        `Page /${slug} taken down`,
      ]),
    );
  });

  it('the homepage follows its sections, live banners and newest posts', async () => {
    const before = data(
      await api()
        .get(`${API}/admin/home-sections`)
        .set(bearer(owner))
        .expect(200),
    ) as { key: string; isActive: boolean }[];
    const banners: string[] = [];
    let postId: string | null = null;
    try {
      const reordered = [...before]
        .reverse()
        .map((s) => ({ key: s.key, isActive: s.key !== 'collections' }));
      await api()
        .put(`${API}/admin/home-sections`)
        .set(bearer(owner))
        .send({ sections: reordered.slice(1) })
        .expect(400);
      await api()
        .put(`${API}/admin/home-sections`)
        .set(bearer(owner))
        .send({ sections: reordered })
        .expect(200);

      const t = tag();
      await post(
        '/admin/banners',
        { placement: 'HERO', titleBn: 'x', titleEn: 'x', href: '//evil.test' },
        400,
      );
      const hero = data(
        await post('/admin/banners', {
          placement: 'HERO',
          titleBn: `উৎসব ${t}`,
          titleEn: `Festive ${t}`,
          ctaEn: 'Shop the box',
          href: '/collection/festive',
          isActive: true,
          sortOrder: 0,
        }),
      );
      const scheduled = data(
        await post('/admin/banners', {
          placement: 'PROMO',
          titleBn: `পরে ${t}`,
          titleEn: `Later ${t}`,
          isActive: true,
          startsAt: new Date(Date.now() + HOUR).toISOString(),
        }),
      );
      banners.push(hero.id, scheduled.id);
      expect(scheduled.state).toBe('SCHEDULED');

      const postSlug = `news-${t}`;
      const p = data(
        await post('/admin/content', {
          kind: 'POST',
          slug: postSlug,
          titleBn: 'খবর',
          titleEn: `News ${t}`,
          summaryEn: 'Something new',
          blocksBn: [{ type: 'paragraph', text: 'নতুন' }],
          blocksEn: [{ type: 'paragraph', text: 'New' }],
          showInFooter: true, // ignored for posts
        }),
      );
      postId = p.id;
      expect(p.showInFooter).toBe(false);
      await post(`/admin/content/${p.id}/publish`, {}, 200);

      const home = data(
        await api().get(`${API}/content/home?lang=en`).expect(200),
      );
      expect(home.sections).toEqual(
        reordered.filter((s) => s.isActive).map((s) => s.key),
      );
      expect(home.hero).toMatchObject({
        title: `Festive ${t}`,
        cta: 'Shop the box',
        href: '/collection/festive',
      });
      expect(home.promos.map((b: any) => b.title)).not.toContain(`Later ${t}`);
      expect(home.posts[0]).toMatchObject({
        slug: postSlug,
        title: `News ${t}`,
      });

      const list = await api().get(`${API}/content/posts?lang=bn`).expect(200);
      expect(list.body.meta).toMatchObject({ pageNumber: 1, pageSize: 12 });
      expect(data(list)[0]).toMatchObject({
        slug: postSlug,
        title: `News ${t}`,
      });
      expect(
        data(await api().get(`${API}/content/posts/${postSlug}?lang=en`)),
      ).toMatchObject({ kind: 'POST', blocksLocale: 'en' });
    } finally {
      if (postId) await post(`/admin/content/${postId}/unpublish`, {}, 200);
      for (const id of banners)
        await api()
          .delete(`${API}/admin/banners/${id}`)
          .set(bearer(owner))
          .expect(200);
      await api()
        .put(`${API}/admin/home-sections`)
        .set(bearer(owner))
        .send({
          sections: before.map((s) => ({ key: s.key, isActive: s.isActive })),
        })
        .expect(200);
    }
  });

  it('redirects an old address once, without chains, for staff only', async () => {
    const t = tag();
    const r = data(
      await post('/admin/redirects', {
        fromPath: `/en/Product/Old-${t}/`,
        toPath: `/product/new-${t}`,
      }),
    );
    expect(r.fromPath).toBe(`/product/old-${t}`);
    expect(
      data(
        await api()
          .get(`${API}/content/redirect`)
          .query({ path: `/product/old-${t}`, lang: 'en' })
          .expect(200),
      ),
    ).toEqual({ toPath: `/product/new-${t}`, permanent: true });

    await post(
      '/admin/redirects',
      { fromPath: `/product/older-${t}`, toPath: `/product/old-${t}` },
      400,
    );
    await post(
      '/admin/redirects',
      { fromPath: `/product/old-${t}`, toPath: '/shop' },
      409,
    );
    await post('/admin/redirects', { fromPath: '/', toPath: '/shop' }, 400);

    await api()
      .delete(`${API}/admin/redirects/${r.id}`)
      .set(bearer(owner))
      .expect(200);
    await api()
      .get(`${API}/content/redirect`)
      .query({ path: `/product/old-${t}` })
      .expect(404);

    const customer = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Curious',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api().get(`${API}/admin/content`).set(bearer(customer)).expect(403);
    await api().get(`${API}/admin/redirects`).expect(401);
  });
  it('keeps header and footer menus whole, in order, with safe links (D-58)', async () => {
    const put = (menu: string, items: unknown[], status = 200) =>
      api()
        .put(`${API}/admin/menus/${menu}`)
        .set(bearer(owner))
        .send({ items })
        .expect(status);
    const before = {
      header: data(
        await api().get(`${API}/admin/menus/header`).set(bearer(owner)),
      ),
      footer: data(
        await api().get(`${API}/admin/menus/footer`).set(bearer(owner)),
      ),
    };
    const t = tag();
    try {
      const saved = data(
        await put('header', [
          {
            labelBn: ' উপহার ',
            labelEn: 'Gifts',
            href: `/en/collection/g-${t}`,
          },
          {
            labelBn: 'চ্যাট',
            labelEn: 'Chat',
            href: 'https://wa.me/8801700000000',
          },
        ]),
      );
      expect(saved).toEqual([
        { labelBn: 'উপহার', labelEn: 'Gifts', href: `/collection/g-${t}` },
        {
          labelBn: 'চ্যাট',
          labelEn: 'Chat',
          href: 'https://wa.me/8801700000000',
        },
      ]);
      await put('FOOTER', [
        { labelBn: 'কর্পোরেট', labelEn: 'Corporate', href: '/corporate' },
      ]);

      // The storefront gets both menus, in English (D-72).
      const en = data(
        await api()
          .get(`${API}/content/menus`)
          .query({ lang: 'en' })
          .expect(200),
      );
      expect(en).toEqual({
        header: [
          { label: 'Gifts', href: `/collection/g-${t}` },
          { label: 'Chat', href: 'https://wa.me/8801700000000' },
        ],
        footer: [{ label: 'Corporate', href: '/corporate' }],
      });
      const bn = data(
        await api().get(`${API}/content/menus?lang=bn`).expect(200),
      );
      expect(bn.header.map((l: { label: string }) => l.label)).toEqual([
        'Gifts',
        'Chat',
      ]);
      // A Bengali label is optional now.
      await put('FOOTER', [{ labelEn: 'Corporate', href: '/corporate' }]);

      // Reordering replaces the whole list; nothing is left behind.
      await put('header', [
        {
          labelBn: 'চ্যাট',
          labelEn: 'Chat',
          href: 'https://wa.me/8801700000000',
        },
      ]);
      expect(
        await prisma.menuItem.findMany({
          where: { menu: 'HEADER' },
          select: { sortOrder: true, labelEn: true },
        }),
      ).toEqual([{ sortOrder: 0, labelEn: 'Chat' }]);

      // A bad row refuses the whole save and says which row.
      const bad = await put(
        'header',
        [
          { labelBn: 'ক', labelEn: 'A', href: '/shop' },
          { labelBn: 'খ', labelEn: 'B', href: 'javascript:alert(1)' },
        ],
        400,
      );
      expect(bad.body.message).toMatch(/^Link 2: /);
      await put('sidebar', [], 400);
      expect(await prisma.menuItem.count({ where: { menu: 'HEADER' } })).toBe(
        1,
      );

      // The database refuses a dangerous link even if the API is bypassed.
      await expect(
        prisma.menuItem.create({
          data: {
            menu: 'FOOTER',
            sortOrder: 5,
            labelBn: 'x',
            labelEn: 'x',
            href: 'javascript:alert(1)',
          },
        }),
      ).rejects.toThrow();

      const audit = await prisma.auditLog.findFirst({
        where: { entityType: 'MenuItem', entityId: 'HEADER' },
        orderBy: { createdAt: 'desc' },
      });
      expect(audit?.summary).toBe('Header menu changed');

      const customer = data(
        await api()
          .post(`${API}/auth/register`)
          .send({
            fullName: 'Menu Peeker',
            phone: freshPhone(),
            password: 'Sweet-Treats-9',
          })
          .expect(201),
      ).accessToken as string;
      await api()
        .put(`${API}/admin/menus/header`)
        .set(bearer(customer))
        .send({ items: [] })
        .expect(403);
      await api().get(`${API}/admin/menus/header`).expect(401);
    } finally {
      await put('header', before.header);
      await put('footer', before.footer);
    }
  });
});
