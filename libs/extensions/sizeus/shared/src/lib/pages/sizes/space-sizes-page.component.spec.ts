import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import {
  ISizeRecordItem,
  ISizeusApiService,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { Observable, of } from 'rxjs';
import { SpaceSizesPageComponent } from './space-sizes-page.component';

// Verifies: sizeus#ac:space-matrix-shows-current-values

const recordItem = (
  id: string,
  contactID: string,
  sizeTypeID: string,
  value: string,
  effectiveDate: string,
  extra: Partial<ISizeRecordItem['record']> = {},
): ISizeRecordItem => ({
  id,
  record: {
    contactID,
    sizeTypeID,
    value,
    system: 'EU',
    effectiveDate,
    createdAt: `${effectiveDate}T10:00:00Z`,
    ...extra,
  },
});

class FakeSizeusApiService implements ISizeusApiService {
  public items: ISizeRecordItem[] = [];

  public createSizeRecord(): Observable<ISizeRecordItem> {
    throw new Error('not used by this spec');
  }
  public getContactSizes(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
  public getContactSizeHistory(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
  public getContactCurrentSizes(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
  public getSpaceSizes(): Observable<readonly ISizeRecordItem[]> {
    return of([...this.items]);
  }
}

describe('SpaceSizesPageComponent', () => {
  let api: FakeSizeusApiService;
  const paramMap$ = of(
    convertToParamMap({ spaceType: 'family', spaceID: 'f1' }),
  );

  beforeEach(() => {
    api = new FakeSizeusApiService();
    TestBed.configureTestingModule({
      imports: [SpaceSizesPageComponent],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: SIZEUS_API_SERVICE, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$,
            snapshot: { paramMap: convertToParamMap({}) },
          },
        },
      ],
    });
  });

  it('renders one row per member and one column per size type in use', () => {
    api.items = [
      recordItem('a', 'emma', 'footwear-kids', '33', '2026-06-01'),
      recordItem('b', 'emma', 'height', '134', '2026-05-01', { system: 'cm' }),
      recordItem('c', 'adam', 'footwear-adult', '42', '2026-06-01'),
    ];
    const fixture = TestBed.createComponent(SpaceSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(
      host.querySelectorAll('[data-testid="sizes-matrix-row"]'),
    ).toHaveLength(2);
    // 1 header column (Member) + 3 size-type columns.
    const headerCells = host.querySelectorAll('table.sizes-matrix thead th');
    expect(headerCells).toHaveLength(4);
    const rowLinks = host.querySelectorAll(
      '[data-testid="sizes-matrix-row-link"]',
    );
    expect(Array.from(rowLinks).map((el) => el.textContent?.trim())).toEqual([
      'adam',
      'emma',
    ]);
  });

  it('shows the CURRENT value in a cell, not the latest-created record', () => {
    api.items = [
      recordItem('a', 'emma', 'footwear-kids', '32', '2026-01-10', {
        createdAt: '2026-06-15T00:00:00Z',
      }),
      recordItem('b', 'emma', 'footwear-kids', '33', '2026-06-01', {
        createdAt: '2026-01-01T00:00:00Z',
      }),
    ];
    const fixture = TestBed.createComponent(SpaceSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const value = host.querySelector('[data-testid="sizes-matrix-value"]');
    expect(value?.textContent?.replace(/\s+/g, ' ').trim()).toBe('EU 33');
  });

  it('renders an empty cell, not an error, for a member with no record of a column type', () => {
    api.items = [
      recordItem('a', 'emma', 'footwear-kids', '33', '2026-06-01'),
      recordItem('b', 'adam', 'height', '150', '2026-06-01', { system: 'cm' }),
    ];
    const fixture = TestBed.createComponent(SpaceSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const emptyCells = host.querySelectorAll(
      '[data-testid="sizes-matrix-empty-cell"]',
    );
    // adam has no footwear-kids record; emma has no height record.
    expect(emptyCells.length).toBeGreaterThanOrEqual(2);
    expect(
      host.querySelectorAll('[data-testid="sizes-matrix-cell"]'),
    ).toHaveLength(4); // 2 rows x 2 columns
  });

  it('shows the empty state once loaded with no records, without erroring', () => {
    const fixture = TestBed.createComponent(SpaceSizesPageComponent);
    expect(() => fixture.detectChanges()).not.toThrow();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="sizes-matrix"]')).toBeNull();
  });
});
