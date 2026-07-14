import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonMenuButton,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import {
  ISizeRecordItem,
  SIZEUS_API_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { buildSpaceSizesMatrix, todayISO } from './contact-sizes-view';
import { buildKitSheetCsv, kitSheetCsvFilename } from './kit-sheet-csv';

// Space-level Sizes overview — the entry screen of the Sizes aspect:
//
//   entry: the space side menu's "Sizes" item.
//   exit:  a matrix row (or the open-by-ID affordance) -> that contact's
//          Sizes view (contact/:contactID/sizes); back -> the space's lists.
//
// Team-kit view (AC space-matrix-shows-current-values): member contacts
// (rows) by size types in use across the space (columns), each cell that
// member's CURRENT value, empty where they have no record of that type. It
// mirrors the backend's GetSpaceSizes. Until the contactus members directory
// is wired into this standalone app, rows are the contacts who already have
// at least one record (same limitation as before); a contact with no
// records yet is reachable via the open-by-contact-ID affordance below.
@Component({
  selector: 'sizeus-space-sizes-page',
  templateUrl: './space-sizes-page.component.html',
  styleUrl: './space-sizes-page.component.scss',
  imports: [
    ReactiveFormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCheckbox,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonItemDivider,
    IonLabel,
    IonMenuButton,
    IonTitle,
    IonToolbar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpaceSizesPageComponent implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SIZEUS_API_SERVICE);

  private readonly $paramMap = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly $spaceType = computed(
    () => this.$paramMap().get('spaceType') || '',
  );
  protected readonly $spaceID = computed(
    () => this.$paramMap().get('spaceID') || '',
  );

  // undefined = not loaded yet (loading); [] = loaded and empty.
  protected readonly $items = signal<readonly ISizeRecordItem[] | undefined>(
    undefined,
  );
  protected readonly $error = signal<string | undefined>(undefined);

  protected readonly $matrix = computed(() =>
    buildSpaceSizesMatrix(this.$items() || [], todayISO()),
  );

  // Kit-sheet CSV export (AC kit-sheet-csv-export): size-type selection for
  // the matrix's columns, all selected by default. Tracking DEselections
  // (rather than selections) means a newly-appeared column (e.g. after a
  // reload picks up a size type recorded elsewhere) starts selected without
  // extra wiring.
  protected readonly $deselectedSizeTypeIDs = signal<ReadonlySet<string>>(
    new Set(),
  );
  protected readonly $selectedSizeTypeIDs = computed(() =>
    this.$matrix()
      .columns.map((column) => column.sizeTypeID)
      .filter((sizeTypeID) => !this.$deselectedSizeTypeIDs().has(sizeTypeID)),
  );

  protected readonly $defaultBackUrl = computed(
    () => `/space/${this.$spaceType()}/${this.$spaceID()}/lists`,
  );

  protected readonly contactID = new FormControl<string>('', {
    nonNullable: true,
  });

  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  // Ionic keeps this page alive in the router outlet's stack while a contact
  // Sizes view is on top; on back-navigation the cached instance is
  // re-activated WITHOUT a paramMap re-emission, so refresh here to pick up
  // sizes recorded on the contact screen in the meantime.
  public ionViewWillEnter(): void {
    this.reload();
  }

  private reload(): void {
    const spaceID = this.$spaceID();
    if (!spaceID) {
      return;
    }
    this.api.getSpaceSizes(spaceID).subscribe({
      next: (items) => {
        this.$items.set(items);
        this.$error.set(undefined);
      },
      error: (err) => {
        console.error('Failed to load space sizes', err);
        this.$error.set('Failed to load sizes. Please try again.');
      },
    });
  }

  protected contactSizesUrl(contactID: string): string {
    return `/space/${this.$spaceType()}/${this.$spaceID()}/contact/${contactID}/sizes`;
  }

  protected openContactRow(contactID: string): void {
    this.router
      .navigateByUrl(this.contactSizesUrl(contactID))
      .catch(console.error);
  }

  protected openContact(): void {
    const contactID = this.contactID.value.trim();
    if (!contactID) {
      return;
    }
    this.router
      .navigateByUrl(this.contactSizesUrl(contactID))
      .catch(console.error);
  }

  protected isSizeTypeSelected(sizeTypeID: string): boolean {
    return !this.$deselectedSizeTypeIDs().has(sizeTypeID);
  }

  protected toggleSizeTypeSelection(
    sizeTypeID: string,
    selected: boolean,
  ): void {
    this.$deselectedSizeTypeIDs.update((deselected) => {
      const next = new Set(deselected);
      if (selected) {
        next.delete(sizeTypeID);
      } else {
        next.add(sizeTypeID);
      }
      return next;
    });
  }

  // Client-side kit-sheet CSV download — per AC kit-sheet-csv-export nothing
  // is sent to or stored via the API service as part of exporting; the
  // matrix already loaded for this page is serialized in-browser and handed
  // to the user as a Blob download.
  protected exportCsv(): void {
    const csv = buildKitSheetCsv(this.$matrix(), this.$selectedSizeTypeIDs());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    // Appended to (and removed from) the DOM around the click: some browsers
    // don't reliably fire a download from a detached anchor's click().
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = kitSheetCsvFilename(this.$spaceID());
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
      URL.revokeObjectURL(url);
    }
  }
}
