import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  IonButton,
  IonCard,
  IonInput,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  ToastController,
} from '@ionic/angular/standalone';
import {
  ICreateSizeRecordRequest,
  ISizeRecordItem,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import {
  ISizeTypeEntry,
  MVP_SIZE_TYPE_CATALOG,
  SizeSystem,
  SizeTypeCategory,
} from '@sneat/extension-sizeus-contract';
import { SIZE_TYPE_CATEGORY_TITLES, todayISO } from './contact-sizes-view';

// In-place "record a size" form of the contact Sizes view: pick a size type
// from the catalog (grouped by category), enter the value in one of the
// type's applicable systems, set the effective date (defaults to today) and
// optionally a note + preferred-brand note. On submit the record is appended
// via SIZEUS_API_SERVICE and `recorded` is emitted so the host page refreshes
// the at-a-glance view — the user stays on the same screen (record & look up
// from one screen), so no navigation happens here by design.
@Component({
  selector: 'sizeus-record-size-form',
  templateUrl: './record-size-form.component.html',
  imports: [
    ReactiveFormsModule,
    IonButton,
    IonCard,
    IonInput,
    IonItem,
    IonItemDivider,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonTextarea,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordSizeFormComponent {
  public readonly spaceID = input.required<string>();
  public readonly contactID = input.required<string>();

  // Emits the created record so the host page refreshes the Sizes view.
  public readonly recorded = output<ISizeRecordItem>();

  private readonly api = inject(SIZEUS_API_SERVICE);
  private readonly toastCtrl = inject(ToastController);

  protected readonly categoryTitles = SIZE_TYPE_CATEGORY_TITLES;
  protected readonly categories = Object.keys(
    SIZE_TYPE_CATEGORY_TITLES,
  ) as readonly SizeTypeCategory[];

  protected readonly category = new FormControl<SizeTypeCategory>('footwear', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly sizeTypeID = new FormControl<string | null>(null, [
    Validators.required,
  ]);
  protected readonly system = new FormControl<SizeSystem | null>(null, [
    Validators.required,
  ]);
  protected readonly value = new FormControl<string>('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly effectiveDate = new FormControl<string>(todayISO(), {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.pattern(/^\d{4}-\d{2}-\d{2}$/),
    ],
  });
  protected readonly note = new FormControl<string>('', { nonNullable: true });
  protected readonly preferredBrandNote = new FormControl<string>('', {
    nonNullable: true,
  });

  protected readonly form = new FormGroup({
    category: this.category,
    sizeTypeID: this.sizeTypeID,
    system: this.system,
    value: this.value,
    effectiveDate: this.effectiveDate,
    note: this.note,
    preferredBrandNote: this.preferredBrandNote,
  });

  private readonly $category = toSignal(this.category.valueChanges, {
    initialValue: this.category.value,
  });
  private readonly $sizeTypeID = toSignal(this.sizeTypeID.valueChanges, {
    initialValue: this.sizeTypeID.value,
  });

  // Size types of the selected category, in catalog order.
  protected readonly $sizeTypes = computed<readonly ISizeTypeEntry[]>(() =>
    MVP_SIZE_TYPE_CATALOG.sizeTypes.filter(
      (entry) => entry.category === this.$category(),
    ),
  );

  protected readonly $selectedType = computed<ISizeTypeEntry | undefined>(
    () => {
      const sizeTypeID = this.$sizeTypeID();
      return sizeTypeID
        ? MVP_SIZE_TYPE_CATALOG.sizeTypes.find(
            (entry) => entry.id === sizeTypeID,
          )
        : undefined;
    },
  );

  protected readonly $submitting = signal(false);

  constructor() {
    // Category switch: the previously chosen size type no longer applies.
    this.category.valueChanges.subscribe(() => {
      this.sizeTypeID.setValue(null);
      this.system.setValue(null);
    });
    // Size type chosen: only the type's applicable systems are offered;
    // default to the first one when the current pick no longer applies.
    this.sizeTypeID.valueChanges.subscribe((sizeTypeID) => {
      const entry = MVP_SIZE_TYPE_CATALOG.sizeTypes.find(
        (candidate) => candidate.id === sizeTypeID,
      );
      const systems = entry?.applicableSystems || [];
      const current = this.system.value;
      if (!current || !systems.includes(current)) {
        this.system.setValue(systems[0] || null);
      }
    });
  }

  protected submit(): void {
    if (this.$submitting()) {
      return; // A save is already in flight — block double-submit.
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const note = this.note.value.trim();
    const preferredBrandNote = this.preferredBrandNote.value.trim();
    const request: ICreateSizeRecordRequest = {
      spaceID: this.spaceID(),
      contactID: this.contactID(),
      // Values are asserted non-null by the form's required validators.
      sizeTypeID: this.sizeTypeID.value as string,
      system: this.system.value as SizeSystem,
      value: this.value.value.trim(),
      effectiveDate: this.effectiveDate.value,
      ...(note ? { note } : {}),
      ...(preferredBrandNote ? { preferredBrandNote } : {}),
    };
    this.$submitting.set(true);
    this.api.createSizeRecord(request).subscribe({
      next: (item) => {
        this.$submitting.set(false);
        // Keep type/system/date for quick successive entries; clear the
        // per-record fields.
        this.value.reset();
        this.note.reset();
        this.preferredBrandNote.reset();
        this.form.markAsUntouched();
        this.recorded.emit(item);
      },
      error: (err) => {
        this.$submitting.set(false);
        console.error('Failed to record size', err);
        this.toastCtrl
          .create({
            message: 'Failed to record the size. Please try again.',
            color: 'danger',
            duration: 4000,
          })
          .then((toast) => toast.present())
          .catch(console.error);
      },
    });
  }
}
