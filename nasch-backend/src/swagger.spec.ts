import { swaggerEnabled } from './swagger';

/**
 * The gate is the whole of the protection: when the document is served it is
 * served to anyone, unauthenticated. So which way it defaults is a security
 * decision, not a convenience one, and it is pinned here.
 */
describe('swaggerEnabled', () => {
  describe('by default', () => {
    it('is on in development', () => {
      expect(swaggerEnabled({ NODE_ENV: 'development' })).toBe(true);
    });

    // Fail closed: a deployment that forgot NODE_ENV used to publish the whole
    // route map, unauthenticated.
    it('is OFF when NODE_ENV is not set at all', () => {
      expect(swaggerEnabled({})).toBe(false);
    });

    it('is OFF for any other NODE_ENV, e.g. staging', () => {
      expect(swaggerEnabled({ NODE_ENV: 'staging' })).toBe(false);
    });

    it('is on in test', () => {
      expect(swaggerEnabled({ NODE_ENV: 'test' })).toBe(true);
    });

    it('is OFF in production', () => {
      // A complete map of every route, role and request body saves an attacker
      // the enumeration step. Publishing it has to be a choice someone makes.
      expect(swaggerEnabled({ NODE_ENV: 'production' })).toBe(false);
    });
  });

  describe('the explicit flag wins in both directions', () => {
    it('publishes in production when asked', () => {
      expect(
        swaggerEnabled({ NODE_ENV: 'production', SWAGGER_ENABLED: 'true' }),
      ).toBe(true);
    });

    it('stays hidden in development when asked', () => {
      expect(
        swaggerEnabled({ NODE_ENV: 'development', SWAGGER_ENABLED: 'false' }),
      ).toBe(false);
    });
  });

  describe('anything else falls back to the default', () => {
    it.each(['', 'yes', '1', 'TRUE', 'on'])(
      'treats %p as unset rather than as true',
      (value) => {
        // Only the exact string "true" opens it. A typo in a deployment
        // variable must not be the thing that publishes the API map.
        expect(
          swaggerEnabled({ NODE_ENV: 'production', SWAGGER_ENABLED: value }),
        ).toBe(false);
      },
    );
  });
});
