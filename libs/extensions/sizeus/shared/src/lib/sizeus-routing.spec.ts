import { sizeusRoutes } from './sizeus-routing';

describe('sizeusRoutes', () => {
  it('exposes the lists overview route', () => {
    expect(sizeusRoutes.some((r) => r.path === 'lists')).toBe(true);
  });

  it('exposes the list detail route with listType + listID params', () => {
    expect(
      sizeusRoutes.some((r) => r.path === 'list/:listType/:listID'),
    ).toBe(true);
  });

  it('lazy-loads every route via loadComponent', () => {
    for (const route of sizeusRoutes) {
      expect(typeof route.loadComponent).toBe('function');
    }
  });
});
