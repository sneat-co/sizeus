import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import { FormControl } from '@angular/forms';
import {
  ICreateSizeRecordRequest,
  ISizeRecordItem,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { Observable, of, Subject, throwError } from 'rxjs';
import { todayISO } from './contact-sizes-view';
import { RecordSizeFormComponent } from './record-size-form.component';

type Controls = {
  category: FormControl<string>;
  sizeTypeID: FormControl<string | null>;
  system: FormControl<string | null>;
  value: FormControl<string>;
  effectiveDate: FormControl<string>;
  note: FormControl<string>;
  preferredBrandNote: FormControl<string>;
  submit(): void;
};

describe('RecordSizeFormComponent', () => {
  let fixture: ComponentFixture<RecordSizeFormComponent>;
  let controls: Controls;
  let createRequests: ICreateSizeRecordRequest[];
  let createResult: (
    request: ICreateSizeRecordRequest,
  ) => Observable<ISizeRecordItem>;

  beforeEach(() => {
    createRequests = [];
    createResult = (request) =>
      of({
        id: 'r1',
        record: {
          contactID: request.contactID,
          sizeTypeID: request.sizeTypeID,
          value: request.value,
          system: request.system,
          effectiveDate: request.effectiveDate,
          createdAt: '2026-07-02T10:00:00Z',
        },
      });
    TestBed.configureTestingModule({
      imports: [RecordSizeFormComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideIonicAngular(),
        {
          provide: SIZEUS_API_SERVICE,
          useValue: {
            createSizeRecord: (request: ICreateSizeRecordRequest) => {
              createRequests.push(request);
              return createResult(request);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RecordSizeFormComponent);
    fixture.componentRef.setInput('spaceID', 'f1');
    fixture.componentRef.setInput('contactID', 'emma');
    fixture.detectChanges();
    controls = fixture.componentInstance as unknown as Controls;
  });

  it('defaults the effective date to today and the category to footwear', () => {
    expect(controls.effectiveDate.value).toBe(todayISO());
    expect(controls.category.value).toBe('footwear');
    expect(controls.sizeTypeID.value).toBeNull();
  });

  it('defaults the system to the first applicable one of the chosen size type', () => {
    controls.sizeTypeID.setValue('footwear-kids');
    expect(controls.system.value).toBe('EU'); // catalog: EU first

    controls.category.setValue('body-measurement');
    expect(controls.sizeTypeID.value).toBeNull(); // reset on category switch
    controls.sizeTypeID.setValue('height');
    expect(controls.system.value).toBe('cm');
  });

  it('does not submit an invalid form', () => {
    controls.submit();
    expect(createRequests).toHaveLength(0);
  });

  it('submits the record, omitting empty optional notes, and emits recorded', () => {
    let recorded: ISizeRecordItem | undefined;
    fixture.componentInstance.recorded.subscribe((item) => (recorded = item));
    controls.sizeTypeID.setValue('footwear-kids');
    controls.value.setValue(' 33 ');
    controls.note.setValue('  ');
    controls.submit();

    expect(createRequests).toEqual([
      {
        spaceID: 'f1',
        contactID: 'emma',
        sizeTypeID: 'footwear-kids',
        system: 'EU',
        value: '33',
        effectiveDate: todayISO(),
      },
    ]);
    expect(recorded).toMatchObject({
      record: { value: '33', system: 'EU' },
    });
    // Per-record fields reset for a quick next entry; type/system/date kept.
    expect(controls.value.value).toBe('');
    expect(controls.sizeTypeID.value).toBe('footwear-kids');
    expect(controls.effectiveDate.value).toBe(todayISO());
  });

  it('includes trimmed note and preferred-brand note when provided', () => {
    controls.sizeTypeID.setValue('footwear-kids');
    controls.value.setValue('33');
    controls.note.setValue(' runs small ');
    controls.preferredBrandNote.setValue(' Geox ');
    controls.submit();

    expect(createRequests[0]).toMatchObject({
      note: 'runs small',
      preferredBrandNote: 'Geox',
    });
  });

  it('keeps the entered values and re-enables submit when the API fails', () => {
    createResult = () => throwError(() => new Error('boom'));
    controls.sizeTypeID.setValue('footwear-kids');
    controls.value.setValue('33');
    controls.submit();
    fixture.detectChanges();

    expect(controls.value.value).toBe('33');
    const submitting = (
      fixture.componentInstance as unknown as {
        $submitting(): boolean;
      }
    ).$submitting;
    expect(submitting()).toBe(false);
  });

  it('blocks double-submit while a save is in flight', () => {
    const pending = new Subject<ISizeRecordItem>();
    createResult = () => pending.asObservable();
    controls.sizeTypeID.setValue('footwear-kids');
    controls.value.setValue('33');
    controls.submit();
    controls.submit(); // second click while the first save is in flight

    expect(createRequests).toHaveLength(1);
    const submitting = (
      fixture.componentInstance as unknown as { $submitting(): boolean }
    ).$submitting;
    expect(submitting()).toBe(true);
  });
});
