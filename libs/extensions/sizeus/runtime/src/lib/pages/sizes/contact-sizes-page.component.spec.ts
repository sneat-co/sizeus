import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import {
  ICreateSizeRecordRequest,
  ISizeRecordItem,
  ISizeusApiService,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { ContactSizesPageComponent } from './contact-sizes-page.component';

const recordItem = (
  id: string,
  sizeTypeID: string,
  value: string,
  effectiveDate: string,
  extra: Partial<ISizeRecordItem['record']> = {},
): ISizeRecordItem => ({
  id,
  record: {
    contactID: 'emma',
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
  public getContactSizesCalls = 0;

  public createSizeRecord(
    request: ICreateSizeRecordRequest,
  ): Observable<ISizeRecordItem> {
    const item = recordItem(
      `id-${this.items.length + 1}`,
      request.sizeTypeID,
      request.value,
      request.effectiveDate,
      { system: request.system, contactID: request.contactID },
    );
    this.items.push(item);
    return of(item);
  }
  public getContactSizes(): Observable<readonly ISizeRecordItem[]> {
    this.getContactSizesCalls++;
    return of([...this.items]);
  }
  public getContactSizeHistory(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
  public getContactCurrentSizes(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
  public getSpaceSizes(): Observable<readonly ISizeRecordItem[]> {
    return of([]);
  }
}

describe('ContactSizesPageComponent', () => {
  let api: FakeSizeusApiService;
  const paramMap$ = new BehaviorSubject(
    convertToParamMap({
      spaceType: 'family',
      spaceID: 'f1',
      contactID: 'emma',
    }),
  );

  beforeEach(() => {
    api = new FakeSizeusApiService();
    TestBed.configureTestingModule({
      imports: [ContactSizesPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideIonicAngular(),
        { provide: SIZEUS_API_SERVICE, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    });
  });

  it('shows the CURRENT value per size type at a glance', () => {
    api.items = [
      recordItem('a', 'footwear-kids', '32', '2026-01-10'),
      recordItem('b', 'footwear-kids', '33', '2026-06-01'),
    ];
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const rows = host.querySelectorAll('[data-testid="size-type-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Footwear (kids)');
    const badge = host.querySelector('[data-testid="current-size"]');
    expect(badge?.textContent?.replace(/\s+/g, ' ').trim()).toBe('EU 33');
    expect(rows[0].textContent).toContain('as of 2026-06-01');
  });

  it('shows an approximate conversion hint beside the current value for a reliable pair', () => {
    // Verifies: sizeus#ac:conversion-hint-labelled-approximate
    api.items = [recordItem('a', 'footwear-adult', '42', '2026-06-01')];
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const row = host.querySelector(
      '[data-testid="size-type-row"]',
    ) as HTMLElement;
    expect(row.textContent).toContain('EU');
    const hint = host.querySelector('[data-testid="conversion-hint"]');
    expect(hint?.textContent).toContain('UK 8');
    expect(hint?.textContent).toContain('approx.');
    expect(hint?.textContent).toContain('US 9');
    // The stored record is untouched by rendering the hint.
    expect(api.items[0].record.value).toBe('42');
    expect(api.items[0].record.system).toBe('EU');
  });

  it('shows no conversion hint when no reliable mapping exists for the recorded value', () => {
    // Verifies: sizeus#ac:conversion-hint-labelled-approximate
    // footwear-kids EU 33 is out of the conversion table's range — no hint.
    api.items = [recordItem('a', 'footwear-kids', '33', '2026-06-01')];
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(
      host.querySelector('[data-testid="current-size"]')?.textContent
        ?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('EU 33');
    expect(host.querySelector('[data-testid="conversion-hint"]')).toBeNull();
  });

  it('shows the empty state once loaded with no records', () => {
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    // NB: assert on outerHTML — Ionic's scoped-slot polyfill patches
    // textContent on ion-label under jsdom, returning '' for light DOM text.
    expect(
      host.querySelector('[data-testid="no-sizes-yet"]')?.outerHTML,
    ).toContain('No sizes recorded yet.');
  });

  it('expands the dated history (most recent first) when a row is clicked', () => {
    api.items = [
      recordItem('a', 'footwear-kids', '32', '2026-01-10', {
        note: 'runs small',
      }),
      recordItem('b', 'footwear-kids', '33', '2026-06-01', {
        preferredBrandNote: 'Geox',
      }),
    ];
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('[data-testid="history-row"]')).toHaveLength(
      0,
    );

    (
      host.querySelector('[data-testid="size-type-row"]') as HTMLElement
    ).click();
    fixture.detectChanges();

    const historyRows = host.querySelectorAll('[data-testid="history-row"]');
    expect(historyRows).toHaveLength(2);
    expect(historyRows[0].textContent).toContain('EU 33');
    expect(historyRows[0].textContent).toContain('Preferred brand: Geox');
    expect(historyRows[1].textContent).toContain('EU 32');
    expect(historyRows[1].textContent).toContain('runs small');
  });

  it('refreshes the view after the in-place form records a size', () => {
    const fixture = TestBed.createComponent(ContactSizesPageComponent);
    fixture.detectChanges();
    const callsAfterLoad = api.getContactSizesCalls;

    api.items = [recordItem('a', 'footwear-kids', '33', '2026-07-02')];
    (
      fixture.componentInstance as unknown as { onRecorded(): void }
    ).onRecorded();
    fixture.detectChanges();

    expect(api.getContactSizesCalls).toBe(callsAfterLoad + 1);
    const host = fixture.nativeElement as HTMLElement;
    expect(
      host.querySelector('[data-testid="current-size"]')?.textContent,
    ).toContain('33');
  });
});
