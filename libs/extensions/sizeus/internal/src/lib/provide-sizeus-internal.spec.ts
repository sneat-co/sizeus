import {
  SIZEUS_API_SERVICE,
  SIZEUS_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { InMemorySizeusApiService, ListService } from './services';
import { provideSizeusInternal } from './provide-sizeus-internal';

describe('provideSizeusInternal', () => {
  it('provides ListService and binds it to SIZEUS_SERVICE', () => {
    const providers = provideSizeusInternal();
    expect(providers).toContain(ListService);
    expect(providers).toContainEqual({
      provide: SIZEUS_SERVICE,
      useExisting: ListService,
    });
  });

  it('binds SIZEUS_API_SERVICE to the in-memory sizes API implementation', () => {
    const providers = provideSizeusInternal();
    expect(providers).toContain(InMemorySizeusApiService);
    expect(providers).toContainEqual({
      provide: SIZEUS_API_SERVICE,
      useExisting: InMemorySizeusApiService,
    });
  });
});
