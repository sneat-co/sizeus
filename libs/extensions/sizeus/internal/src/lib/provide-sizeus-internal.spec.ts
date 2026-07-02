import { SIZEUS_SERVICE } from '@sneat/extension-sizeus-contract';
import { ListService } from './services';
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
});
