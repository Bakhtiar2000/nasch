import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AuthGuard } from 'src/guard/auth.guard';
import { BotCheckGuard } from 'src/main/bot-check/bot-check.guard';
import {
  authBeforePermissions,
  permissionsOn,
  routeGuards,
} from 'src/test-utils/route-guards';
import { PERMISSIONS } from './permissions';

/**
 * Every controller, read the way Nest reads it. The convention becomes a check:
 * - a route names a permission, never a role;
 * - `AuthGuard` runs before any permission guard (it is what sets the user);
 * - a route with no guard at all is a *declared* public route, nothing else;
 * - a permission that guards nothing is a checkbox that lies — unless it is
 *   listed below as waiting for a later phase (the list may only shrink).
 */
type Ctor = abstract new (...args: never[]) => unknown;

const controllerFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controllerFiles(path);
    return name.endsWith('.controller.ts') ? [path] : [];
  });

function routes() {
  const found: { controller: Ctor; handler: string }[] = [];
  for (const file of controllerFiles(join(__dirname, '..'))) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const exported = require(file) as Record<string, unknown>;
    for (const value of Object.values(exported)) {
      if (typeof value !== 'function' || !Reflect.getMetadata('path', value))
        continue;
      const controller = value as Ctor;
      for (const handler of Object.getOwnPropertyNames(controller.prototype)) {
        const method = Object.getOwnPropertyDescriptor(
          controller.prototype,
          handler,
        )?.value as object | undefined;
        if (
          handler !== 'constructor' &&
          method &&
          Reflect.getMetadata('method', method) !== undefined
        )
          found.push({ controller, handler });
      }
    }
  }
  return found;
}

const ALL = routes();
const label = (r: (typeof ALL)[number]) => `${r.controller.name}.${r.handler}`;

/** Routes that are public on purpose (no session needed). */
const PUBLIC = new Set([
  'AuthController.register',
  'AuthController.login',
  'AuthController.requestOtp',
  'AuthController.verifyOtp',
  'AuthController.refresh',
  'AuthController.logout',
  'AuthController.forgotPassword',
  'AuthController.resetPassword',
  'TeamController.accept',
  'SettingController.getPublic',
  'LocationController.divisions',
  'LocationController.districts',
  'LocationController.thanas',
  // Guests find their order by number + the phone it was placed with (throttled).
  'OrderController.track',
  // Website inquiries (throttled, honeypot).
  'LeadController.inquire',
  // Newsletter double opt-in and signed unsubscribe links (throttled).
  'ConsentController.subscribe',
  'ConsentController.confirm',
  'ConsentController.unsubscribe',
  'AnalyticsController.events',
  'AnalyticsController.vitals',
  // D-117: a guest browser's own order, by the random visitor id it holds.
  'JourneyController.guest',
  'CategoryController.list',
  'CategoryController.tree',
  'CategoryController.bySlug',
  'CollectionController.list',
  'CollectionController.one',
  'ProductController.list',
  'ProductController.facets',
  'ProductController.sitemap',
  'ProductController.feed',
  'PublicShippingController.summary',
  'ProductController.recent',
  'ReviewController.list',
  'QuestionController.list',
  'BotCheckController.config',
  'DeliveryPromiseController.forProduct',
  'ProductController.together',
  'ProductController.detail',
  'ProductController.suggest',
  'ProductController.popular',
  'ProductController.click',
  'HealthController.liveness',
  'HealthController.readiness',
  'ContentController.home',
  'ContentController.footer',
  'ContentController.menus',
  'ContentController.page',
  'ContentController.posts',
  'ContentController.post',
  'ContentController.redirect',
  'ContentController.sitemap',
  'ContentController.pageBanners',
  'PopupController.live',
]);

/** Permissions whose routes arrive in a later phase. Remove as they are used. */
const NOT_YET_ROUTED = new Set<string>([
  'orders.cancel',
  'orders.override',
  'payments.view',
  'payments.refund',
]);

/** Permissions that shape a response instead of opening a route. */
const FIELD_LEVEL: Record<string, { check: string; files: string[] }> = {
  'products.costs': {
    check: 'canSeeCosts(',
    files: ['product/product.service.ts'],
  },
};

describe('route permissions', () => {
  it('finds the routes', () => {
    expect(ALL.length).toBeGreaterThan(40);
  });

  it('runs AuthGuard before every permission guard', () => {
    expect(
      ALL.filter((r) => !authBeforePermissions(r.controller, r.handler)).map(
        label,
      ),
    ).toEqual([]);
  });

  it('leaves a route unguarded only when it is declared public', () => {
    const unguarded = ALL.filter(
      (r) => routeGuards(r.controller, r.handler).length === 0,
    ).map(label);
    expect(unguarded.filter((l) => !PUBLIC.has(l))).toEqual([]);
  });

  it('keeps the public list honest: each entry exists and is unguarded', () => {
    const labels = new Map(ALL.map((r) => [label(r), r]));
    for (const l of PUBLIC) {
      const r = labels.get(l);
      if (!r) throw new Error(`${l} no longer exists`);
      // A bot check (D-93) keeps a route public: it asks for no session.
      const guards = routeGuards(r.controller, r.handler);
      expect(
        guards.some((g) => g === AuthGuard) ||
          guards.every((g) => g === BotCheckGuard),
      ).toBe(true);
    }
  });

  it('never names a permission outside the catalogue', () => {
    const known = new Set<string>([...PERMISSIONS, 'owner']);
    const bad = ALL.flatMap((r) =>
      permissionsOn(r.controller, r.handler),
    ).filter((p) => !known.has(p));
    expect(bad).toEqual([]);
  });

  it('uses every permission somewhere, or lists it as not yet routed', () => {
    const used = new Set([
      ...ALL.flatMap((r) => permissionsOn(r.controller, r.handler)),
      ...Object.keys(FIELD_LEVEL),
    ]);
    expect(
      PERMISSIONS.filter((p) => !used.has(p) && !NOT_YET_ROUTED.has(p)),
    ).toEqual([]);
    expect([...NOT_YET_ROUTED].filter((p) => used.has(p))).toEqual([]);
  });

  it.each(Object.entries(FIELD_LEVEL))(
    '%s is enforced where it says',
    (_key, { check, files }) => {
      for (const file of files)
        expect(readFileSync(join(__dirname, '..', file), 'utf8')).toContain(
          check,
        );
    },
  );

  it.each([
    ['ProductController', 'create', ['products.manage']],
    ['ProductController', 'adminGet', ['products.view']],
    ['CategoryController', 'create', ['products.manage']],
    ['IntegrationController', 'save', ['owner']],
    ['TeamController', 'invite', ['staff.manage']],
    ['TeamController', 'members', ['staff.manage']],
    ['AuditController', 'list', ['audit.view']],
    ['SettingController', 'update', ['settings.manage']],
  ])('%s.%s needs %j', (name, handler, expected) => {
    const route = ALL.find(
      (r) => r.controller.name === name && r.handler === handler,
    );
    if (!route) throw new Error(`${name}.${handler} not found`);
    expect(permissionsOn(route.controller, route.handler)).toEqual(expected);
  });
});
