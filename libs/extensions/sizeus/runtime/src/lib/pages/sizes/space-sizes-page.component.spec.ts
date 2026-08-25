import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import {
  ISizeRecordItem,
  ISizeusApiService,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';
import { SpaceSizesPageComponent } from './space-sizes-page.component';

// The component's protected export members, accessed directly from specs
// rather than by emulating ion-checkbox's custom-element ionChange event
// (exercised for real by the Playwright e2e instead).
interface ExportableComponent {
  exportCsv(): void;
  isSizeTypeSelected(sizeTypeID: string): boolean;
  toggleSizeTypeSelection(sizeTypeID: string, selected: boolean): void;
}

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
        provideZonelessChangeDetection(),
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

  describe('kit-sheet CSV export (AC kit-sheet-csv-export)', () => {
    // jsdom's Blob doesn't implement .text()/.arrayBuffer(), so the parts
    // passed to `new Blob(...)` are captured at construction time instead of
    // read back off the resulting instance.
    function stubDownload(): {
      csvTexts: string[];
      blobTypes: string[];
      downloadNames: string[];
      restore: () => void;
    } {
      const csvTexts: string[] = [];
      const blobTypes: string[] = [];
      const downloadNames: string[] = [];
      const OriginalBlob = globalThis.Blob;
      // A `new`-able mock: vi.fn()'s mockImplementation is invoked as a
      // constructor when the code under test does `new Blob(...)`, so the
      // stub must itself be constructor-callable rather than an arrow fn.
      function FakeBlob(
        this: Blob,
        parts?: BlobPart[],
        options?: BlobPropertyBag,
      ): Blob {
        csvTexts.push((parts ?? []).join(''));
        blobTypes.push(options?.type ?? '');
        return new OriginalBlob(parts, options);
      }
      const blobSpy = vi
        .spyOn(globalThis, 'Blob')
        .mockImplementation(FakeBlob as unknown as typeof Blob);
      const originalCreateObjectURL = URL.createObjectURL;
      const originalRevokeObjectURL = URL.revokeObjectURL;
      URL.createObjectURL = (() => 'blob:mock') as typeof URL.createObjectURL;
      URL.revokeObjectURL = (() => undefined) as typeof URL.revokeObjectURL;
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
          downloadNames.push(this.download);
        });
      return {
        csvTexts,
        blobTypes,
        downloadNames,
        restore: () => {
          blobSpy.mockRestore();
          URL.createObjectURL = originalCreateObjectURL;
          URL.revokeObjectURL = originalRevokeObjectURL;
          clickSpy.mockRestore();
        },
      };
    }

    it('renders one checkbox per matrix column, all selected by default', () => {
      api.items = [
        recordItem('a', 'adam', 'football-jersey', 'M', '2026-06-01', {
          system: 'alpha',
        }),
        recordItem('b', 'adam', 'football-boots', '9', '2026-06-01', {
          system: 'US',
        }),
      ];
      const fixture = TestBed.createComponent(SpaceSizesPageComponent);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      const checkboxes = host.querySelectorAll(
        '[data-testid^="kit-sheet-type-checkbox-"]',
      );
      expect(checkboxes).toHaveLength(2);

      const component =
        fixture.componentInstance as unknown as ExportableComponent;
      expect(component.isSizeTypeSelected('football-jersey')).toBe(true);
      expect(component.isSizeTypeSelected('football-boots')).toBe(true);
    });

    it('excludes a deselected size type from the exported CSV, without any additional API service call', async () => {
      api.items = [
        recordItem('a', 'adam', 'football-jersey', 'M', '2026-06-01', {
          system: 'alpha',
        }),
        recordItem('b', 'adam', 'football-boots', '9', '2026-06-01', {
          system: 'US',
        }),
      ];
      const fixture = TestBed.createComponent(SpaceSizesPageComponent);
      fixture.detectChanges();

      const createSizeRecordSpy = vi.spyOn(api, 'createSizeRecord');
      const getContactSizesSpy = vi.spyOn(api, 'getContactSizes');
      const getContactSizeHistorySpy = vi.spyOn(api, 'getContactSizeHistory');
      const getContactCurrentSizesSpy = vi.spyOn(
        api,
        'getContactCurrentSizes',
      );
      const getSpaceSizesSpy = vi.spyOn(api, 'getSpaceSizes');

      const component =
        fixture.componentInstance as unknown as ExportableComponent;
      component.toggleSizeTypeSelection('football-boots', false);
      expect(component.isSizeTypeSelected('football-boots')).toBe(false);

      const { csvTexts, blobTypes, downloadNames, restore } = stubDownload();
      try {
        component.exportCsv();
      } finally {
        restore();
      }

      // Nothing is stored server-side as part of the export: no API service
      // method is called beyond the page's own initial load.
      expect(createSizeRecordSpy).not.toHaveBeenCalled();
      expect(getContactSizesSpy).not.toHaveBeenCalled();
      expect(getContactSizeHistorySpy).not.toHaveBeenCalled();
      expect(getContactCurrentSizesSpy).not.toHaveBeenCalled();
      expect(getSpaceSizesSpy).not.toHaveBeenCalled();

      expect(blobTypes).toEqual(['text/csv;charset=utf-8;']);
      expect(csvTexts).toEqual(['Member,Football jersey\r\nadam,alpha M']);
      // House-style filename: sizes-<spaceID>.csv (spaceID 'f1' from this
      // describe block's paramMap).
      expect(downloadNames).toEqual(['sizes-f1.csv']);
    });

    it('exports every column when none are deselected', () => {
      api.items = [
        recordItem('a', 'adam', 'football-jersey', 'M', '2026-06-01', {
          system: 'alpha',
        }),
        recordItem('b', 'adam', 'football-boots', '9', '2026-06-01', {
          system: 'US',
        }),
      ];
      const fixture = TestBed.createComponent(SpaceSizesPageComponent);
      fixture.detectChanges();

      const component =
        fixture.componentInstance as unknown as ExportableComponent;
      const { csvTexts, restore } = stubDownload();
      try {
        component.exportCsv();
      } finally {
        restore();
      }

      expect(csvTexts).toEqual([
        'Member,Football jersey,Football boots\r\nadam,alpha M,US 9',
      ]);
    });
  });
});
