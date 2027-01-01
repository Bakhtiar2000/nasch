import {
  DEFAULT_MAX_IN_FLIGHT,
  kindOf,
  maxInFlight,
  shouldShed,
} from './load-shedding.middleware';

describe('load shedding', () => {
  it('reads MAX_IN_FLIGHT, 0 switching it off', () => {
    expect(maxInFlight(undefined)).toBe(DEFAULT_MAX_IN_FLIGHT);
    expect(maxInFlight('50')).toBe(50);
    expect(maxInFlight('0')).toBe(0);
    expect(maxInFlight('lots')).toBe(DEFAULT_MAX_IN_FLIGHT);
  });

  it('sheds reads at the cap and writes a quarter later', () => {
    expect(shouldShed(99, 100, 'GET', '/api/v1/products')).toBe(false);
    expect(shouldShed(100, 100, 'GET', '/api/v1/products')).toBe(true);
    expect(shouldShed(100, 100, 'POST', '/api/v1/orders')).toBe(false);
    expect(shouldShed(125, 100, 'POST', '/api/v1/orders')).toBe(true);
  });

  it('sheds visit statistics first, at three quarters of the cap', () => {
    expect(kindOf('POST', '/api/v1/events')).toBe('analytics');
    expect(kindOf('POST', '/api/v1/events/identify')).toBe('analytics');
    expect(kindOf('POST', '/api/v1/vitals')).toBe('analytics');
    expect(kindOf('POST', '/api/v1/eventsx')).toBe('write');
    expect(kindOf('GET', '/api/v1/admin/reports/visitors')).toBe('read');
    expect(shouldShed(74, 100, 'POST', '/api/v1/events')).toBe(false);
    expect(shouldShed(75, 100, 'POST', '/api/v1/events')).toBe(true);
    expect(shouldShed(75, 100, 'POST', '/api/v1/vitals')).toBe(true);
    // A page read and an order are still admitted at that load.
    expect(shouldShed(75, 100, 'GET', '/api/v1/products')).toBe(false);
    expect(shouldShed(75, 100, 'POST', '/api/v1/orders')).toBe(false);
  });

  it('never sheds monitoring, and never when switched off', () => {
    expect(shouldShed(1000, 100, 'GET', '/health/ready')).toBe(false);
    expect(shouldShed(1000, 100, 'GET', '/metrics')).toBe(false);
    expect(shouldShed(1000, 0, 'GET', '/api/v1/products')).toBe(false);
  });
});
