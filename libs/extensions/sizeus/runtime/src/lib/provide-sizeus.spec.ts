import {
  SIZEUS_API_SERVICE,
  SIZEUS_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { InMemorySizeusApiService, ListService } from './services';
import { provideSizeus } from './provide-sizeus';

describe('provideSizeus', () => {
  it('provides ListService and binds it to SIZEUS_SERVICE', () => {
    const providers = provideSizeus();
    expect(providers).toContain(ListService);
    expect(providers).toContainEqual({
      provide: SIZEUS_SERVICE,
      useExisting: ListService,
    });
  });

  it('binds SIZEUS_API_SERVICE to the in-memory sizes API implementation', () => {
    const providers = provideSizeus();
    expect(providers).toContain(InMemorySizeusApiService);
    expect(providers).toContainEqual({
      provide: SIZEUS_API_SERVICE,
      useExisting: InMemorySizeusApiService,
    });
  });
});
