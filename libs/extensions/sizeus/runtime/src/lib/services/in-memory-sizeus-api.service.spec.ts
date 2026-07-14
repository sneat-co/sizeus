import { firstValueFrom } from 'rxjs';
import {
  ICreateSizeRecordRequest,
  ISizeRecordItem,
} from '@sneat/extension-sizeus-contract';
import { InMemorySizeusApiService } from './in-memory-sizeus-api.service';

const createRequest = (
  overrides: Partial<ICreateSizeRecordRequest> = {},
): ICreateSizeRecordRequest => ({
  spaceID: 'family1',
  contactID: 'emma',
  sizeTypeID: 'footwear-kids',
  value: '33',
  system: 'EU',
  effectiveDate: '2026-07-02',
  ...overrides,
});

describe('InMemorySizeusApiService', () => {
  let service: InMemorySizeusApiService;

  beforeEach(() => {
    service = new InMemorySizeusApiService();
  });

  it('creates a record with a generated id and a stamped createdAt', async () => {
    const item = await firstValueFrom(
      service.createSizeRecord(
        createRequest({ note: 'wide fit', preferredBrandNote: 'Geox' }),
      ),
    );
    expect(item.id).toBeTruthy();
    expect(item.record.createdAt).toBeTruthy();
    expect(item.record).toMatchObject({
      contactID: 'emma',
      sizeTypeID: 'footwear-kids',
      value: '33',
      system: 'EU',
      effectiveDate: '2026-07-02',
      note: 'wide fit',
      preferredBrandNote: 'Geox',
    });
  });

  it('stores and returns the record exactly as recorded, with no conversion hint fields injected', async () => {
    // Verifies: sizeus#ac:conversion-hint-labelled-approximate
    // footwear-adult EU 42 has reliable UK/US conversion hints, but those are
    // render-time only (see contact-sizes-view.conversionHints) — the API
    // layer must never mutate the stored/returned record to carry them.
    const created = await firstValueFrom(
      service.createSizeRecord(
        createRequest({ sizeTypeID: 'footwear-adult', value: '42' }),
      ),
    );
    expect(created.record.value).toBe('42');
    expect(created.record.system).toBe('EU');
    expect(Object.keys(created.record).sort()).toEqual(
      ['contactID', 'sizeTypeID', 'value', 'system', 'effectiveDate', 'createdAt'].sort(),
    );

    const read = await firstValueFrom(
      service.getContactSizes('family1', 'emma'),
    );
    expect(read).toHaveLength(1);
    expect(read[0].record.value).toBe('42');
    expect(read[0].record.system).toBe('EU');
    expect(Object.keys(read[0].record).sort()).toEqual(
      ['contactID', 'sizeTypeID', 'value', 'system', 'effectiveDate', 'createdAt'].sort(),
    );
  });

  it('omits empty optional notes instead of storing empty strings', async () => {
    const item = await firstValueFrom(
      service.createSizeRecord(createRequest()),
    );
    expect('note' in item.record).toBe(false);
    expect('preferredBrandNote' in item.record).toBe(false);
  });

  it('rejects a request missing a required field', async () => {
    await expect(
      firstValueFrom(service.createSizeRecord(createRequest({ value: ' ' }))),
    ).rejects.toThrow('missing required field: value');
  });

  it('rejects a non-ISO effective date', async () => {
    await expect(
      firstValueFrom(
        service.createSizeRecord(createRequest({ effectiveDate: '02/07/26' })),
      ),
    ).rejects.toThrow('effectiveDate must be an ISO date');
  });

  it('keeps records scoped per space and per contact', async () => {
    await firstValueFrom(service.createSizeRecord(createRequest()));
    await firstValueFrom(
      service.createSizeRecord(createRequest({ contactID: 'noah' })),
    );
    await firstValueFrom(
      service.createSizeRecord(createRequest({ spaceID: 'other-space' })),
    );

    const emmaItems = await firstValueFrom(
      service.getContactSizes('family1', 'emma'),
    );
    expect(emmaItems).toHaveLength(1);
    expect(emmaItems[0].record.contactID).toBe('emma');

    const spaceItems = await firstValueFrom(service.getSpaceSizes('family1'));
    expect(spaceItems).toHaveLength(2);
  });

  it('filters history by size type', async () => {
    await firstValueFrom(service.createSizeRecord(createRequest()));
    await firstValueFrom(
      service.createSizeRecord(
        createRequest({ sizeTypeID: 'height', value: '134', system: 'cm' }),
      ),
    );
    const history = await firstValueFrom(
      service.getContactSizeHistory('family1', 'emma', 'footwear-kids'),
    );
    expect(history).toHaveLength(1);
    expect(history[0].record.sizeTypeID).toBe('footwear-kids');
  });

  it('returns one current record per size type, per the shared current rule', async () => {
    await firstValueFrom(
      service.createSizeRecord(
        createRequest({ value: '32', effectiveDate: '2026-01-10' }),
      ),
    );
    await firstValueFrom(
      service.createSizeRecord(
        createRequest({ value: '33', effectiveDate: '2026-06-01' }),
      ),
    );
    // Future-dated record must stay dormant.
    await firstValueFrom(
      service.createSizeRecord(
        createRequest({ value: '34', effectiveDate: '2199-01-01' }),
      ),
    );
    await firstValueFrom(
      service.createSizeRecord(
        createRequest({
          sizeTypeID: 'height',
          value: '134',
          system: 'cm',
          effectiveDate: '2026-05-01',
        }),
      ),
    );

    const current = await firstValueFrom(
      service.getContactCurrentSizes('family1', 'emma'),
    );
    const byType = new Map<string, ISizeRecordItem>(
      current.map((item) => [item.record.sizeTypeID, item]),
    );
    expect(current).toHaveLength(2);
    expect(byType.get('footwear-kids')?.record.value).toBe('33');
    expect(byType.get('height')?.record.value).toBe('134');
  });
});
